/**
 * Live updates for the academy.
 *
 * Screens never poll. They listen for "something changed" events and refetch
 * what they show. This module is the single place those events come from
 * outside the current tab.
 *
 * Practice mode (now): a BroadcastChannel carries changes between tabs of the
 * same browser, so Esther in one tab and a student in another see each other's
 * messages instantly.
 *
 * Live mode (week two): the same `connect`/`publish`/`onStatus` shape is backed
 * by Supabase Realtime, which keeps one WebSocket open per browser and pushes
 * row changes (`postgres_changes`) for the tables a person may read. Row-level
 * security decides what each person receives, so a student only hears about
 * their own cohort's class chat and their own private conversation with Esther.
 * Nothing else in the app needs to change.
 */

export type RealtimeEvent = { kind: 'changed'; collection: string; from: string };
export type RealtimeStatus = 'live' | 'offline';

const TAB_ID = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Math.random());
const CHANNEL = 'endowed-academy-live';

let channel: BroadcastChannel | null = null;
const handlers = new Set<(e: RealtimeEvent) => void>();
const statusHandlers = new Set<(s: RealtimeStatus) => void>();
let status: RealtimeStatus = 'offline';

function setStatus(s: RealtimeStatus) {
  status = s;
  statusHandlers.forEach((h) => h(s));
}

/** Opens the connection once. Safe to call many times. */
export function connect(): void {
  if (channel || typeof BroadcastChannel === 'undefined') return;
  channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (m: MessageEvent<RealtimeEvent>) => {
    const e = m.data;
    if (!e || e.from === TAB_ID) return;
    handlers.forEach((h) => h(e));
  };
  setStatus('live');
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => setStatus(channel ? 'live' : 'offline'));
    window.addEventListener('offline', () => setStatus('offline'));
  }
}

/** Tells every other open tab (and, in live mode, every other person allowed to see it) that a collection changed. */
export function publish(collection: string): void {
  connect();
  channel?.postMessage({ kind: 'changed', collection, from: TAB_ID } satisfies RealtimeEvent);
}

export function onRemoteChange(fn: (e: RealtimeEvent) => void): () => void {
  connect();
  handlers.add(fn);
  return () => { handlers.delete(fn); };
}

export function onStatus(fn: (s: RealtimeStatus) => void): () => void {
  connect();
  statusHandlers.add(fn);
  fn(status);
  return () => { statusHandlers.delete(fn); };
}
