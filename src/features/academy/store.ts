// Practice-mode storage for the academy: everything lives in this browser's
// IndexedDB, seeded with clearly marked sample content. It exists so the whole
// academy can be tried before the academy's own Supabase project is set up.
import { createStore, get, set, del, clear } from 'idb-keyval';
import { publish, onRemoteChange } from './realtime';
import { notify } from '@/lib/data/events';
import type {
  Person, Programme, Cohort, Week, Lesson, MediaItem, Workbook, Assignment, Submission, Enrolment, Payment, Progress,
  Note, Thread, Reply, ChatMessage, ChatRead, Group, AnswerEntry, LiveSession, StoryPost, StoryComment, Announcement, Notification, Prompt, Draft, Certificate, FocusSession,
  SiteContent, AuditEvent,
} from './types';

const db = createStore('endowed-academy-practice', 'kv');

export interface AcademyCollections {
  people: Person[];
  programmes: Programme[];
  cohorts: Cohort[];
  weeks: Week[];
  lessons: Lesson[];
  media: MediaItem[];
  workbook: Workbook | null;
  readingPositions: { id: string; studentId: string; chapterId: string; scroll: number; updatedAt: string }[];
  assignments: Assignment[];
  submissions: Submission[];
  enrolments: Enrolment[];
  payments: Payment[];
  progress: Progress[];
  notes: Note[];
  threads: Thread[];
  replies: Reply[];
  chat: ChatMessage[];
  chatReads: ChatRead[];
  groups: Group[];
  answers: AnswerEntry[];
  sessions: LiveSession[];
  stories: StoryPost[];
  storyComments: StoryComment[];
  announcements: Announcement[];
  notifications: Notification[];
  prompts: Prompt[];
  drafts: Draft[];
  certificates: Certificate[];
  focus: FocusSession[];
  site: SiteContent | null;
  audit: AuditEvent[];
  meta: { seededAt: string; version: number; extras?: string[] } | null;
}
export type AKey = keyof AcademyCollections;

const empty = (k: AKey): unknown => (k === 'workbook' || k === 'site' || k === 'meta' ? null : []);
const cache = new Map<AKey, unknown>();

// When another tab (or, in live mode, another person) changes something,
// forget our copy so the next read is fresh, then let screens refresh.
onRemoteChange((e) => {
  if (e.collection === '*') { cache.forEach((_, k) => bump(k)); cache.clear(); } else { bump(e.collection as AKey); cache.delete(e.collection as AKey); }
  notify('academy');
});
const queues = new Map<AKey, Promise<unknown>>();

// Bumped whenever a collection is written or invalidated, so a slow read that
// started earlier can never put an older copy back into memory.
const gen = new Map<AKey, number>();
const bump = (key: AKey) => gen.set(key, (gen.get(key) ?? 0) + 1);

async function load<K extends AKey>(key: K): Promise<AcademyCollections[K]> {
  return ((await get(key, db)) as AcademyCollections[K] | undefined) ?? (empty(key) as AcademyCollections[K]);
}

export async function aread<K extends AKey>(key: K): Promise<AcademyCollections[K]> {
  if (cache.has(key)) return cache.get(key) as AcademyCollections[K];
  const started = gen.get(key) ?? 0;
  const value = await load(key);
  if ((gen.get(key) ?? 0) === started && !cache.has(key)) cache.set(key, value);
  return (cache.get(key) as AcademyCollections[K] | undefined) ?? value;
}

/**
 * Queued read-modify-write for one collection. Screens refresh after every
 * change, so bookkeeping that no screen shows (like "last opened") passes
 * `silent` to avoid a reload, and reads must never trigger a broadcasting write.
 */
export function aupdate<K extends AKey, R = void>(
  key: K,
  fn: (current: AcademyCollections[K]) => { next: AcademyCollections[K]; result: R } | Promise<{ next: AcademyCollections[K]; result: R }>,
  opts: { silent?: boolean } = {},
): Promise<R> {
  const prev = queues.get(key) ?? Promise.resolve();
  const run = prev.catch(() => undefined).then(async () => {
    // Read from storage, not memory: another tab may have written a moment ago.
    const current = await load(key);
    const { next, result } = await fn(structuredClone(current));
    await set(key, next, db);
    bump(key);
    cache.set(key, next);
    // Silent bookkeeping is never broadcast, or two open tabs would ping-pong reloads.
    if (!opts.silent) { notify('academy'); publish(key); }
    return result;
  });
  queues.set(key, run);
  return run;
}

export async function awrite<K extends AKey>(key: K, value: AcademyCollections[K]): Promise<void> {
  await set(key, value, db);
  bump(key);
  cache.set(key, value);
}

export const putBlob = (id: string, blob: Blob) => set(`blob:${id}`, blob, db);
export const getBlob = (id: string) => get<Blob>(`blob:${id}`, db);
export const deleteBlob = (id: string) => del(`blob:${id}`, db);

/** Wipes the practice academy so it re-seeds fresh sample content. */
export async function resetPractice(): Promise<void> {
  await clear(db);
  cache.clear();
  notify('academy');
  publish('*');
}
