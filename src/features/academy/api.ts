// The academy API used by every academy page. In practice mode it runs on
// the browser store; the Supabase version (week 2) keeps the same functions.
// Every call checks who is asking, so the rules match what the database
// security policies will enforce.
import { AppError } from '@/lib/data/errors';
import { hashPassword, safeEqual, passwordProblems } from '@/features/auth/crypto';
import { aread, aupdate, putBlob, getBlob, deleteBlob, resetPractice } from './store';
import { ensureAcademySeeded, DEFAULT_PREFS, PRACTICE_ACCOUNTS } from './seed';
import {
  lessonAccess, accessState, weekReleaseAt, currentWeekIndex, isLessonComplete, certificateEligibility, latestSubmission,
  assignmentState, classChannel, dmChannel, groupChannel, submissionsFor, cohortPhase, wordCount, formatWhen,
} from './rules';
import type {
  Person, PublicPerson, Role, StaffRole, Cohort, Week, Lesson, Assignment, Submission, Enrolment, Payment, Progress, Note,
  Thread, Announcement, NotificationKind, Prompt, Draft, Certificate, SiteContent,
  MediaItem, Workbook, Preferences, Bookmark, ID, Programme, Group, AnswerEntry, LiveSession, StoryPost, StoryComment,
} from './types';
import { rank, topicOf, topicLabel, looksLikeQuestion, similarity, OTHER_TOPIC } from './matching';

const SESSION_KEY = 'endowed.academy.session';
const SESSION_TTL = 7 * 86_400_000;
const nowIso = () => new Date().toISOString();
const newId = () => crypto.randomUUID();

export const isPractice = true;

// ------------------------------------------------------------------ people
function toPublic(p: Person): PublicPerson {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { salt, hash, ...rest } = p;
  return rest;
}
export const STAFF: StaffRole[] = ['owner', 'admin', 'assistant', 'tutor'];
export const isStaff = (r: Role | undefined | null): r is StaffRole => !!r && (STAFF as Role[]).includes(r);

export type Permission =
  | 'desk' | 'cohorts' | 'lessons' | 'enrol' | 'review' | 'moderate' | 'message' | 'announce' | 'payments' | 'team' | 'site' | 'certificates';

export function can(p: Pick<Person, 'role'> | null | undefined, perm: Permission, site?: SiteContent | null): boolean {
  if (!p || !isStaff(p.role)) return false;
  if (p.role === 'owner' || p.role === 'admin') return perm !== 'team' || p.role === 'owner';
  const a = site?.assistantCan;
  if (p.role === 'assistant') {
    return perm === 'desk'
      || (perm === 'review' && !!a?.reviewAssignments) || (perm === 'moderate' && !!a?.moderate)
      || (perm === 'message' && !!a?.message) || (perm === 'enrol' && !!a?.enrolStudents)
      || (perm === 'lessons' && !!a?.editLessons) || (perm === 'announce' && !!a?.announce);
  }
  // Tutors teach: they review work, answer questions and post announcements.
  return ['desk', 'review', 'moderate', 'message', 'announce'].includes(perm);
}

async function sessionPerson(): Promise<Person | null> {
  await ensureAcademySeeded();
  try {
    const s = JSON.parse(readSession() ?? 'null') as { id: string; exp: number } | null;
    if (!s || s.exp < Date.now()) return null;
    const p = (await aread('people')).find((x) => x.id === s.id);
    return p && !p.disabled ? p : null;
  } catch { return null; }
}
async function requirePerson(): Promise<Person> {
  const p = await sessionPerson();
  if (!p) throw new AppError('unauthorized', 'Please sign in to continue.');
  return p;
}
async function requirePerm(perm: Permission): Promise<Person> {
  const p = await requirePerson();
  if (!can(p, perm, await aread('site'))) throw new AppError('forbidden', 'You don’t have permission to do that.');
  return p;
}
// Each tab keeps its own sign-in, so Esther and a student can use two tabs side by side.
// A new tab starts as whoever signed in most recently.
function readSession(): string | null {
  try { return sessionStorage.getItem(SESSION_KEY) ?? localStorage.getItem(SESSION_KEY); } catch { return localStorage.getItem(SESSION_KEY); }
}
function clearSession() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch { /* storage may be off */ }
  localStorage.removeItem(SESSION_KEY);
}
function startSession(p: Person) {
  const v = JSON.stringify({ id: p.id, exp: Date.now() + SESSION_TTL });
  try { sessionStorage.setItem(SESSION_KEY, v); } catch { /* storage may be off */ }
  localStorage.setItem(SESSION_KEY, v);
}
async function audit(actorId: ID, action: string, target: string) {
  await aupdate('audit', (l) => ({ next: [{ id: newId(), at: nowIso(), actorId, action, target }, ...l].slice(0, 500), result: undefined }));
}
async function notifyPeople(ids: ID[], kind: NotificationKind, title: string, body: string, link: string) {
  if (!ids.length) return;
  const people = await aread('people');
  const pref: Record<NotificationKind, keyof Preferences['notify'] | null> = { lesson: 'lessons', deadline: 'deadlines', feedback: 'feedback', announcement: 'announcements', community: 'community', message: null, enrolment: null };
  const target = ids.filter((pid) => { const p = people.find((x) => x.id === pid); const k = pref[kind]; return p && (!k || p.preferences.notify[k]); });
  await aupdate('notifications', (l) => ({ next: [...target.map((personId) => ({ id: newId(), personId, kind, title, body, link, createdAt: nowIso(), readAt: null })), ...l].slice(0, 2000), result: undefined }));
}
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export const session = {
  async me(): Promise<PublicPerson | null> { const p = await sessionPerson(); return p ? toPublic(p) : null; },

  async signIn(emailRaw: string, password: string): Promise<PublicPerson> {
    await ensureAcademySeeded();
    const email = emailRaw.trim().toLowerCase();
    const p = (await aread('people')).find((x) => x.email === email);
    const { hash } = await hashPassword(password, p?.salt || '00'.repeat(16));
    if (!p || !p.hash || !safeEqual(hash, p.hash)) throw new AppError('unauthorized', 'That email and password don’t match.');
    if (p.disabled) throw new AppError('forbidden', 'This account has been switched off. Contact the academy.');
    startSession(p);
    return toPublic(p);
  },

  async register(input: { name: string; email: string; password: string; phone?: string }): Promise<PublicPerson> {
    await ensureAcademySeeded();
    const email = input.email.trim().toLowerCase();
    const fields: Record<string, string> = {};
    if (input.name.trim().length < 2) fields.name = 'Enter your full name.';
    if (!validEmail(email)) fields.email = 'Enter a valid email address.';
    const pw = passwordProblems(input.password);
    if (pw) fields.password = pw;
    if (Object.keys(fields).length) throw new AppError('validation', 'Check the highlighted fields.', fields);
    const creds = await hashPassword(input.password);
    const p = await aupdate('people', (list) => {
      if (list.some((x) => x.email === email)) throw new AppError('conflict', 'An account with this email already exists. Sign in instead.', { email: 'An account with this email already exists.' });
      const rec: Person = {
        id: newId(), email, name: input.name.trim(), role: 'student', headline: '', bio: '', photoMediaId: null, phone: input.phone?.trim() ?? '',
        goals: [], preferences: structuredClone(DEFAULT_PREFS), onboardedAt: null, createdAt: nowIso(), disabled: false, ...creds,
      };
      return { next: [...list, rec], result: rec };
    });
    startSession(p);
    return toPublic(p);
  },

  async signOut() { clearSession(); },

  /** Practice mode only: jump straight into a sample account. */
  async practiceAs(kind: keyof typeof PRACTICE_ACCOUNTS): Promise<PublicPerson> {
    const a = PRACTICE_ACCOUNTS[kind];
    return session.signIn(a.email, a.password);
  },

  async requestPasswordReset(email: string): Promise<void> {
    if (!validEmail(email.trim())) throw new AppError('validation', 'Enter a valid email address.', { email: 'Enter a valid email address.' });
    // Practice mode sends no email. The real reset email arrives when Supabase is connected.
  },

  async updateProfile(patch: Partial<Pick<Person, 'name' | 'headline' | 'bio' | 'phone' | 'goals' | 'photoMediaId'>>): Promise<PublicPerson> {
    const me = await requirePerson();
    if (patch.name !== undefined && patch.name.trim().length < 2) throw new AppError('validation', 'Enter your full name.', { name: 'Enter your full name.' });
    const next = await aupdate('people', (l) => { const i = l.findIndex((x) => x.id === me.id); l[i] = { ...l[i], ...patch, name: (patch.name ?? l[i].name).trim() }; return { next: l, result: l[i] }; });
    return toPublic(next);
  },

  async updatePreferences(patch: Partial<Preferences>): Promise<PublicPerson> {
    const me = await requirePerson();
    const next = await aupdate('people', (l) => { const i = l.findIndex((x) => x.id === me.id); l[i] = { ...l[i], preferences: { ...l[i].preferences, ...patch, notify: { ...l[i].preferences.notify, ...(patch.notify ?? {}) } } }; return { next: l, result: l[i] }; });
    return toPublic(next);
  },

  async completeOnboarding(goals: string[], prefs: Partial<Preferences>): Promise<void> {
    const me = await requirePerson();
    await aupdate('people', (l) => { const i = l.findIndex((x) => x.id === me.id); l[i] = { ...l[i], goals, onboardedAt: nowIso(), preferences: { ...l[i].preferences, ...prefs } }; return { next: l, result: undefined }; });
  },

  async changePassword(current: string, next: string): Promise<void> {
    const me = await requirePerson();
    const { hash } = await hashPassword(current, me.salt || '00'.repeat(16));
    if (!me.hash || !safeEqual(hash, me.hash)) throw new AppError('validation', 'Your current password is incorrect.', { current: 'Your current password is incorrect.' });
    const problem = passwordProblems(next);
    if (problem) throw new AppError('validation', problem, { next: problem });
    const creds = await hashPassword(next);
    await aupdate('people', (l) => ({ next: l.map((x) => (x.id === me.id ? { ...x, ...creds } : x)), result: undefined }));
  },

  async resetPracticeData(): Promise<void> {
    await resetPractice();
    clearSession();
  },
};

// ------------------------------------------------------------------ media
const objectUrls = new Map<string, string>();
function kindOf(mime: string): MediaItem['kind'] {
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('image/')) return 'image';
  if (/pdf|word|document|text|rtf|opendocument/.test(mime)) return 'document';
  return 'other';
}
const LIMITS: Record<MediaItem['scope'], { types: RegExp; maxMb: number }> = {
  lesson: { types: /^(video|audio)\/|pdf|word|document|presentation|image\//, maxMb: 500 },
  submission: { types: /pdf|word|document|text\/plain|rtf|opendocument|image\/(png|jpeg)/, maxMb: 20 },
  public: { types: /^image\/(png|jpeg|webp|svg\+xml)$/, maxMb: 8 },
  workbook: { types: /pdf/, maxMb: 50 },
  story: { types: /^image\/(png|jpeg|webp)$/, maxMb: 6 },
};

export const media = {
  async upload(file: File, scope: MediaItem['scope']): Promise<MediaItem> {
    const me = await requirePerson();
    if (scope !== 'submission' && scope !== 'story' && !isStaff(me.role)) throw new AppError('forbidden', 'Only academy staff can upload this kind of file.');
    const rule = LIMITS[scope];
    const type = file.type || 'application/octet-stream';
    if (!rule.types.test(type)) throw new AppError('validation', scope === 'submission' ? 'Upload a PDF, Word document, text file or image.' : scope === 'story' ? 'Use a JPG, PNG or WebP photo.' : 'That file type isn’t supported here.');
    if (file.size > rule.maxMb * 1024 * 1024) throw new AppError('validation', `That file is larger than ${rule.maxMb} MB.`);
    const item: MediaItem = { id: newId(), filename: file.name.replace(/[^\w.\- ]+/g, '_').slice(0, 120), mimeType: type, sizeBytes: file.size, kind: kindOf(type), ownerId: me.id, scope, createdAt: nowIso() };
    await putBlob(item.id, file);
    await aupdate('media', (l) => ({ next: [item, ...l], result: undefined }));
    return item;
  },

  /** Returns a short-lived URL only to people allowed to see the file. */
  async url(mediaId: ID | null | undefined): Promise<string | null> {
    if (!mediaId) return null;
    const item = (await aread('media')).find((m) => m.id === mediaId);
    if (!item) return null;
    if (item.scope === 'story') {
      // Story photos follow their post: the author and staff always; classmates once it's
      // published; everyone once Esther features it publicly with the author's consent.
      const post = (await aread('stories')).find((p) => p.coverMediaId === mediaId);
      const me = await sessionPerson();
      const ok = !!post && (post.featured && post.allowPublic && post.status === 'published'
        || (!!me && (isStaff(me.role) || me.id === post.authorId || (post.status === 'published' && (await canReadStories(me))))));
      if (!ok && !(me && item.ownerId === me.id)) return null;
    } else if (item.scope !== 'public') {
      const me = await sessionPerson();
      if (!me) return null;
      if (!isStaff(me.role)) {
        if (item.scope === 'submission' && item.ownerId !== me.id) {
          // Classmates may read a submission only when the assignment is shared with the class.
          const subs = (await aread('submissions')).filter((s) => s.fileMediaId === mediaId);
          const asg = await aread('assignments');
          const ok = await Promise.all(subs.map(async (s) => {
            const a = asg.find((x) => x.id === s.assignmentId);
            return !!a?.shareWithClass && (await activeEnrolment(me.id, a.cohortId)) !== null;
          }));
          if (!ok.some(Boolean)) return null;
        }
        if (item.scope === 'lesson') {
          const lesson = (await aread('lessons')).find((l) => l.videoMediaId === mediaId || l.audioMediaId === mediaId || l.resources.some((r) => r.mediaId === mediaId));
          if (!lesson) return null;
          const open = await studentLessonOpen(me, lesson);
          if (!open) return null;
        }
      }
    }
    if (objectUrls.has(mediaId)) return objectUrls.get(mediaId)!;
    const blob = await getBlob(mediaId);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    objectUrls.set(mediaId, url);
    return url;
  },

  async info(mediaId: ID | null | undefined): Promise<MediaItem | null> {
    if (!mediaId) return null;
    return (await aread('media')).find((m) => m.id === mediaId) ?? null;
  },

  async remove(mediaId: ID): Promise<void> {
    await requirePerm('lessons');
    await deleteBlob(mediaId);
    await aupdate('media', (l) => ({ next: l.filter((m) => m.id !== mediaId), result: undefined }));
  },
};

// ------------------------------------------------------------------ public
export interface CohortOffer { cohort: Cohort; seatsLeft: number; full: boolean }
export const catalog = {
  async programme(): Promise<Programme> { await ensureAcademySeeded(); return (await aread('programmes'))[0]; },
  async site(): Promise<SiteContent> { await ensureAcademySeeded(); return (await aread('site'))!; },
  async openCohorts(): Promise<CohortOffer[]> {
    await ensureAcademySeeded();
    const [cohorts, enrols] = await Promise.all([aread('cohorts'), aread('enrolments')]);
    return cohorts.filter((c) => c.enrolOpen && c.status !== 'archived' && cohortPhase(c) !== 'ended').map((c) => {
      const taken = enrols.filter((e) => e.cohortId === c.id && e.status === 'active').length;
      return { cohort: c, seatsLeft: Math.max(0, c.capacity - taken), full: taken >= c.capacity };
    }).sort((a, b) => a.cohort.startDate.localeCompare(b.cohort.startDate));
  },
  async cohort(cohortId: ID): Promise<Cohort | null> { await ensureAcademySeeded(); return (await aread('cohorts')).find((c) => c.id === cohortId) ?? null; },
  async curriculum(): Promise<{ index: number; title: string; courseCode: string; lessons: string[] }[]> {
    await ensureAcademySeeded();
    const offers = await catalog.openCohorts();
    const cohortId = offers[0]?.cohort.id ?? (await aread('cohorts'))[0]?.id;
    const [weeks, lessons] = await Promise.all([aread('weeks'), aread('lessons')]);
    return weeks.filter((w) => w.cohortId === cohortId && !w.hidden).sort((a, b) => a.index - b.index).map((w) => ({
      index: w.index, title: w.title, courseCode: w.courseCode,
      lessons: lessons.filter((l) => l.weekId === w.id && !l.hidden && l.status === 'published').sort((a, b) => a.order - b.order).map((l) => l.title),
    }));
  },
  async verifyCertificate(code: string): Promise<{ name: string; programme: string; cohort: string; issuedAt: string } | null> {
    await ensureAcademySeeded();
    const c = (await aread('certificates')).find((x) => x.code.toUpperCase() === code.trim().toUpperCase() && !x.revokedAt);
    if (!c) return null;
    const [people, cohorts, prog] = await Promise.all([aread('people'), aread('cohorts'), aread('programmes')]);
    // Only the name, programme and date: never grades or other records.
    return { name: people.find((p) => p.id === c.studentId)?.name ?? 'Student', programme: prog[0]?.title ?? '', cohort: cohorts.find((x) => x.id === c.cohortId)?.name ?? '', issuedAt: c.issuedAt };
  },
};

// ------------------------------------------------------------------ enrolment
async function activeEnrolment(studentId: ID, cohortId?: ID): Promise<Enrolment | null> {
  const list = (await aread('enrolments')).filter((e) => e.studentId === studentId && e.status !== 'revoked' && (!cohortId || e.cohortId === cohortId));
  return list.find((e) => e.status === 'active') ?? list[0] ?? null;
}
async function studentLessonOpen(me: Person, lesson: Lesson): Promise<boolean> {
  const [cohorts, weeks] = await Promise.all([aread('cohorts'), aread('weeks')]);
  const cohort = cohorts.find((c) => c.id === lesson.cohortId); const week = weeks.find((w) => w.id === lesson.weekId);
  if (!cohort || !week) return false;
  const e = (await aread('enrolments')).find((x) => x.studentId === me.id && x.cohortId === cohort.id) ?? null;
  return lessonAccess({ enrolment: e, cohort, week, lesson }).open;
}

export const enrol = {
  /** Starts enrolment: an account is needed, then a payment is created on the server side. */
  async start(cohortId: ID, currency: 'NGN' | 'USD' = 'NGN'): Promise<Payment> {
    const me = await requirePerson();
    const cohort = await catalog.cohort(cohortId);
    if (!cohort || !cohort.enrolOpen) throw new AppError('not_found', 'Enrolment for this cohort isn’t open.');
    const amount = currency === 'USD' ? cohort.priceUSD : cohort.priceNGN;
    if (amount == null) throw new AppError('validation', 'That currency isn’t available for this cohort.');
    const existing = (await aread('enrolments')).find((e) => e.studentId === me.id && e.cohortId === cohortId);
    if (existing?.status === 'active') throw new AppError('conflict', 'You’re already enrolled in this cohort.');
    const offer = (await catalog.openCohorts()).find((o) => o.cohort.id === cohortId);
    if (offer?.full) throw new AppError('conflict', 'This cohort is full. Contact the academy to join the waiting list.');
    // Reuse a pending payment so going back and forth never creates duplicates.
    const pending = (await aread('payments')).find((p) => p.studentId === me.id && p.cohortId === cohortId && p.status === 'pending' && p.currency === currency);
    if (pending) return pending;
    const pay: Payment = { id: newId(), cohortId, studentId: me.id, provider: 'practice', reference: `PRACTICE-${Date.now().toString(36).toUpperCase()}`, amount, currency, status: 'pending', createdAt: nowIso(), verifiedAt: null };
    await aupdate('payments', (l) => ({ next: [pay, ...l], result: undefined }));
    await aupdate('enrolments', (l) => {
      if (existing) return { next: l.map((e) => (e.id === existing.id ? { ...e, status: 'pending_payment' as const, paymentId: pay.id, revokedAt: null } : e)), result: undefined };
      return { next: [...l, { id: newId(), cohortId, studentId: me.id, status: 'pending_payment', source: 'payment', paymentId: pay.id, note: '', enrolledBy: null, createdAt: nowIso(), revokedAt: null }], result: undefined };
    });
    return pay;
  },

  async payment(paymentId: ID): Promise<Payment | null> {
    const me = await requirePerson();
    const p = (await aread('payments')).find((x) => x.id === paymentId) ?? null;
    if (p && p.studentId !== me.id && !can(me, 'payments', await aread('site'))) return null;
    return p;
  },

  /**
   * Practice checkout only. With Paystack, this is replaced by the provider's
   * verified webhook; the browser never decides that a payment succeeded.
   */
  async practiceComplete(paymentId: ID, outcome: 'success' | 'failed'): Promise<Payment> {
    const me = await requirePerson();
    const pay = await aupdate('payments', (l) => {
      const i = l.findIndex((p) => p.id === paymentId && p.studentId === me.id);
      if (i < 0) throw new AppError('not_found', 'Payment not found.');
      if (l[i].status === 'success') return { next: l, result: l[i] }; // idempotent
      l[i] = { ...l[i], status: outcome, verifiedAt: outcome === 'success' ? nowIso() : null };
      return { next: l, result: l[i] };
    });
    if (pay.status === 'success') await activateFromPayment(pay);
    return pay;
  },

  async mine(): Promise<{ enrolment: Enrolment; cohort: Cohort }[]> {
    const me = await requirePerson();
    const [enrols, cohorts] = await Promise.all([aread('enrolments'), aread('cohorts')]);
    return enrols.filter((e) => e.studentId === me.id).map((e) => ({ enrolment: e, cohort: cohorts.find((c) => c.id === e.cohortId)! })).filter((x) => x.cohort);
  },
};

async function activateFromPayment(pay: Payment) {
  const changed = await aupdate('enrolments', (l) => {
    const i = l.findIndex((e) => e.studentId === pay.studentId && e.cohortId === pay.cohortId);
    if (i >= 0 && l[i].status === 'active') return { next: l, result: false };
    if (i >= 0) l[i] = { ...l[i], status: 'active', source: 'payment', paymentId: pay.id };
    else l.push({ id: newId(), cohortId: pay.cohortId, studentId: pay.studentId, status: 'active', source: 'payment', paymentId: pay.id, note: '', enrolledBy: null, createdAt: nowIso(), revokedAt: null });
    return { next: l, result: true };
  });
  if (changed) await notifyPeople([pay.studentId], 'enrolment', 'You’re enrolled', 'Welcome to the academy. Your dashboard is ready.', '/learn');
}

// ------------------------------------------------------------------ student
export interface LessonCard { lesson: Lesson; week: Week; open: boolean; reason: string; availableAt: string | null; complete: boolean; positionSec: number }
export interface StudentContext { me: PublicPerson; enrolment: Enrolment; cohort: Cohort; state: ReturnType<typeof accessState> }

async function studentContext(): Promise<{ me: Person; enrolment: Enrolment; cohort: Cohort } | null> {
  const me = await requirePerson();
  const e = await activeEnrolment(me.id);
  if (!e) return null;
  const cohort = (await aread('cohorts')).find((c) => c.id === e.cohortId);
  return cohort ? { me, enrolment: e, cohort } : null;
}

async function courseFor(ctx: { me: Person; enrolment: Enrolment; cohort: Cohort }) {
  const [weeks, lessons, progress] = await Promise.all([aread('weeks'), aread('lessons'), aread('progress')]);
  const staff = isStaff(ctx.me.role);
  const ws = weeks.filter((w) => w.cohortId === ctx.cohort.id && (staff || !w.hidden)).sort((a, b) => a.index - b.index);
  return ws.map((week) => ({
    week, releaseAt: weekReleaseAt(ctx.cohort, week).toISOString(),
    lessons: lessons.filter((l) => l.weekId === week.id && (staff || (!l.hidden && l.status === 'published'))).sort((a, b) => a.order - b.order).map((lesson): LessonCard => {
      const acc = lessonAccess({ enrolment: ctx.enrolment, cohort: ctx.cohort, week, lesson, staff });
      const p = progress.find((x) => x.id === `${ctx.me.id}:${lesson.id}`);
      return { lesson, week, open: acc.open, reason: acc.reason, availableAt: acc.availableAt?.toISOString() ?? null, complete: isLessonComplete(p, lesson), positionSec: p?.positionSec ?? 0 };
    }),
  }));
}

export const learn = {
  async context(): Promise<StudentContext | null> {
    const ctx = await studentContext();
    if (!ctx) return null;
    return { me: toPublic(ctx.me), enrolment: ctx.enrolment, cohort: ctx.cohort, state: accessState(ctx.enrolment, ctx.cohort) };
  },

  async course() {
    const ctx = await studentContext();
    if (!ctx) throw new AppError('forbidden', 'Enrol in a cohort to see the course.');
    return courseFor(ctx);
  },

  async home() {
    const ctx = await studentContext();
    if (!ctx) return null;
    const course = await courseFor(ctx);
    const all = course.flatMap((w) => w.lessons);
    const open = all.filter((l) => l.open);
    const progress = (await aread('progress')).filter((p) => p.studentId === ctx.me.id);
    const recent = [...progress].sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt))[0];
    const resume = all.find((l) => l.lesson.id === recent?.lessonId && l.open && !l.complete) ?? open.find((l) => !l.complete) ?? null;
    const [assignments, allSubs, ann, prompts, groups] = await Promise.all([aread('assignments'), aread('submissions'), aread('announcements'), aread('prompts'), aread('groups')]);
    const subs = submissionsFor(ctx.me.id, allSubs, groups);
    const mine = assignments.filter((a) => a.cohortId === ctx.cohort.id).map((a) => {
      const latest = latestSubmission(subs.filter((s) => s.assignmentId === a.id));
      return { assignment: a, latest: latest ?? null, state: assignmentState(a, latest) };
    });
    const weekNow = currentWeekIndex(ctx.cohort);
    const newThisWeek = course.find((w) => w.week.index === weekNow)?.lessons ?? [];
    return {
      cohort: ctx.cohort, state: accessState(ctx.enrolment, ctx.cohort), weekNow, totalWeeks: course.length,
      completed: all.filter((l) => l.complete).length, totalLessons: all.length,
      resume, newThisWeek,
      due: mine.filter((m) => m.state === 'todo' || m.state === 'overdue' || m.state === 'needs_revision').sort((a, b) => a.assignment.dueAt.localeCompare(b.assignment.dueAt)).slice(0, 3),
      feedback: mine.filter((m) => m.latest?.feedback).sort((a, b) => (b.latest!.feedback!.at).localeCompare(a.latest!.feedback!.at)).slice(0, 2),
      announcements: ann.filter((a) => a.cohortId === ctx.cohort.id).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt)).slice(0, 2),
      prompt: prompts.filter((p) => p.cohortId === ctx.cohort.id && p.weekIndex <= Math.max(1, weekNow)).sort((a, b) => b.weekIndex - a.weekIndex)[0] ?? null,
    };
  },

  async lesson(lessonId: ID) {
    const ctx = await studentContext();
    const me = ctx?.me ?? (await requirePerson());
    const lessons = await aread('lessons');
    const lesson = lessons.find((l) => l.id === lessonId);
    if (!lesson) throw new AppError('not_found', 'That lesson doesn’t exist.');
    const staff = isStaff(me.role);
    const cohort = (await aread('cohorts')).find((c) => c.id === lesson.cohortId)!;
    const week = (await aread('weeks')).find((w) => w.id === lesson.weekId)!;
    const enrolment = (await aread('enrolments')).find((e) => e.studentId === me.id && e.cohortId === cohort.id) ?? null;
    const acc = lessonAccess({ enrolment, cohort, week, lesson, staff });
    if (!acc.open) {
      // Locked lessons reveal only their title and when they open.
      return { locked: true as const, title: lesson.title, weekTitle: week.title, reason: acc.reason, availableAt: acc.availableAt?.toISOString() ?? null };
    }
    const ordered = (await courseFor({ me, enrolment: enrolment ?? ({} as Enrolment), cohort })).flatMap((w) => w.lessons);
    const idx = ordered.findIndex((l) => l.lesson.id === lessonId);
    const progress = (await aread('progress')).find((p) => p.id === `${me.id}:${lessonId}`) ?? null;
    const note = (await aread('notes')).find((n) => n.studentId === me.id && n.lessonId === lessonId) ?? null;
    const threads = (await aread('threads')).filter((t) => t.lessonId === lessonId && !t.hidden).length;
    await aupdate('progress', (l) => {
      const i = l.findIndex((p) => p.id === `${me.id}:${lessonId}`);
      if (i >= 0) l[i] = { ...l[i], lastOpenedAt: nowIso() };
      else l.push({ id: `${me.id}:${lessonId}`, studentId: me.id, lessonId, positionSec: 0, watchedSec: 0, completedAt: null, lastOpenedAt: nowIso() });
      return { next: l, result: undefined };
    }, { silent: true });
    return {
      locked: false as const, lesson, week, cohort, progress, note, threads, preview: staff,
      prev: idx > 0 ? ordered[idx - 1] : null, next: idx >= 0 && idx < ordered.length - 1 ? ordered[idx + 1] : null,
      videoUrl: lesson.videoMediaId ? await media.url(lesson.videoMediaId) : lesson.videoUrl,
      audioUrl: lesson.audioMediaId ? await media.url(lesson.audioMediaId) : lesson.audioUrl,
      resources: await Promise.all(lesson.resources.map(async (r) => ({ ...r, url: await media.url(r.mediaId), info: await media.info(r.mediaId) }))),
    };
  },

  /** Saves the playback position. Called every 15 seconds and on pause, not every second. */
  async saveProgress(lessonId: ID, positionSec: number, playedSec: number): Promise<void> {
    const me = await requirePerson();
    const lesson = (await aread('lessons')).find((l) => l.id === lessonId);
    if (!lesson || (!isStaff(me.role) && !(await studentLessonOpen(me, lesson)))) return;
    await aupdate('progress', (l) => {
      const i = l.findIndex((p) => p.id === `${me.id}:${lessonId}`);
      const base = i >= 0 ? l[i] : { id: `${me.id}:${lessonId}`, studentId: me.id, lessonId, positionSec: 0, watchedSec: 0, completedAt: null, lastOpenedAt: nowIso() };
      const rec: Progress = { ...base, positionSec: Math.max(0, positionSec), watchedSec: Math.min(lesson.durationSec || Infinity, base.watchedSec + Math.max(0, Math.min(playedSec, 120))), lastOpenedAt: nowIso() };
      if (i >= 0) l[i] = rec; else l.push(rec);
      return { next: l, result: undefined };
    });
  },

  async setComplete(lessonId: ID, done: boolean): Promise<void> {
    const me = await requirePerson();
    await aupdate('progress', (l) => {
      const i = l.findIndex((p) => p.id === `${me.id}:${lessonId}`);
      const base = i >= 0 ? l[i] : { id: `${me.id}:${lessonId}`, studentId: me.id, lessonId, positionSec: 0, watchedSec: 0, completedAt: null, lastOpenedAt: nowIso() };
      const rec = { ...base, completedAt: done ? nowIso() : null, watchedSec: done ? base.watchedSec : 0 };
      if (i >= 0) l[i] = rec; else l.push(rec);
      return { next: l, result: undefined };
    });
  },

  async saveNote(lessonId: ID, text: string, bookmarks: Bookmark[]): Promise<Note> {
    const me = await requirePerson();
    return aupdate('notes', (l) => {
      const i = l.findIndex((n) => n.studentId === me.id && n.lessonId === lessonId);
      const rec: Note = { id: i >= 0 ? l[i].id : newId(), studentId: me.id, lessonId, text: text.slice(0, 20000), bookmarks: bookmarks.slice(0, 200), updatedAt: nowIso() };
      if (i >= 0) l[i] = rec; else l.push(rec);
      return { next: l, result: rec };
    });
  },

  async allNotes() {
    const me = await requirePerson();
    const [notes, lessons] = await Promise.all([aread('notes'), aread('lessons')]);
    return notes.filter((n) => n.studentId === me.id && (n.text.trim() || n.bookmarks.length)).map((n) => ({ note: n, lesson: lessons.find((l) => l.id === n.lessonId) ?? null })).sort((a, b) => b.note.updatedAt.localeCompare(a.note.updatedAt));
  },

  async workbook(): Promise<{ book: Workbook; position: { chapterId: string; scroll: number } | null; locked: boolean }> {
    const me = await requirePerson();
    const ctx = await studentContext();
    const book = (await aread('workbook'))!;
    const locked = !isStaff(me.role) && (!ctx || accessState(ctx.enrolment, ctx.cohort) !== 'active');
    const pos = (await aread('readingPositions')).find((p) => p.studentId === me.id) ?? null;
    return { book: locked ? { ...book, chapters: [] } : book, position: pos, locked };
  },
  /**
   * Automatic deadline reminders: one the day before something is due, one once
   * it is overdue. Each is created once (fixed ids), so calling this often is safe.
   * Practice mode runs it when a student opens the academy; in live mode a
   * scheduled job runs it hourly and also sends email.
   */
  async checkReminders(): Promise<number> {
    const ctx = await studentContext();
    if (!ctx || accessState(ctx.enrolment, ctx.cohort) !== 'active' || !ctx.me.preferences.notify.deadlines) return 0;
    const [assignments, subs, groups, existing] = await Promise.all([aread('assignments'), aread('submissions'), aread('groups'), aread('notifications')]);
    const mine = submissionsFor(ctx.me.id, subs, groups);
    const now = Date.now();
    const have = new Set(existing.filter((n) => n.personId === ctx.me.id).map((n) => n.id));
    const due: { id: string; title: string; body: string; link: string }[] = [];
    for (const a of assignments.filter((x) => x.cohortId === ctx.cohort.id)) {
      if (mine.some((x) => x.assignmentId === a.id)) continue;
      const left = new Date(a.dueAt).getTime() - now;
      const link = `/learn/assignments/${a.id}`;
      if (left < 0 && left > -14 * 86_400_000) due.push({ id: `rem:${a.id}:${ctx.me.id}:overdue`, title: `“${a.title}” is overdue`, body: 'It’s not too late. Hand it in when you can, or message Esther if you need help.', link });
      else if (left >= 0 && left <= 86_400_000) due.push({ id: `rem:${a.id}:${ctx.me.id}:soon`, title: `“${a.title}” is due ${formatWhen(a.dueAt)}`, body: 'A quick reminder so it doesn’t sneak up on you.', link });
    }
    for (const x of (await aread('sessions')).filter((y) => y.cohortId === ctx.cohort.id)) {
      const left = new Date(x.startsAt).getTime() - now;
      if (left > 0 && left <= 2 * 3_600_000) due.push({ id: `rem:live:${x.id}:${ctx.me.id}`, title: `Live soon: ${x.title}`, body: `Starts ${formatWhen(x.startsAt)}. The Join button opens 15 minutes before.`, link: '/learn/live' });
    }
    const fresh = due.filter((d) => !have.has(d.id));
    if (!fresh.length) return 0;
    await aupdate('notifications', (l) => ({ next: [...fresh.map((d) => ({ id: d.id, personId: ctx.me.id, kind: 'deadline' as const, title: d.title, body: d.body, link: d.link, createdAt: nowIso(), readAt: null })), ...l.filter((n) => !fresh.some((d) => d.id === n.id))].slice(0, 2000), result: undefined }));
    return fresh.length;
  },

  async sessions() {
    const ctx = await studentContext();
    if (!ctx) return [];
    return (await aread('sessions')).filter((x) => x.cohortId === ctx.cohort.id).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  },

  async saveReading(chapterId: string, scroll: number): Promise<void> {
    const me = await requirePerson();
    await aupdate('readingPositions', (l) => {
      const i = l.findIndex((p) => p.studentId === me.id);
      const rec = { id: me.id, studentId: me.id, chapterId, scroll, updatedAt: nowIso() };
      if (i >= 0) l[i] = rec; else l.push(rec);
      return { next: l, result: undefined };
    }, { silent: true });
  },

  async assignments() {
    const ctx = await studentContext();
    if (!ctx) return [];
    const [list, allSubs, weeks, groups] = await Promise.all([aread('assignments'), aread('submissions'), aread('weeks'), aread('groups')]);
    const subs = submissionsFor(ctx.me.id, allSubs, groups);
    return list.filter((a) => a.cohortId === ctx.cohort.id).sort((a, b) => a.dueAt.localeCompare(b.dueAt)).map((a) => {
      const latest = latestSubmission(subs.filter((s) => s.assignmentId === a.id));
      const group = a.groupWork ? groups.find((g) => g.assignmentId === a.id && g.memberIds.includes(ctx.me.id)) ?? null : null;
      return { assignment: a, week: weeks.find((w) => w.id === a.weekId) ?? null, latest: latest ?? null, state: assignmentState(a, latest), group: group ? { id: group.id, name: group.name } : null };
    });
  },

  async assignment(assignmentId: ID) {
    const ctx = await studentContext();
    if (!ctx) throw new AppError('forbidden', 'Enrol in a cohort to see assignments.');
    const a = (await aread('assignments')).find((x) => x.id === assignmentId && x.cohortId === ctx.cohort.id);
    if (!a) throw new AppError('not_found', 'That assignment doesn’t exist.');
    const [subs, groups, people] = await Promise.all([aread('submissions'), aread('groups'), aread('people')]);
    const own = submissionsFor(ctx.me.id, subs, groups).filter((s) => s.assignmentId === a.id);
    const ownIds = new Set(own.map((s) => s.id));
    const history = own.sort((x, y) => y.version - x.version)
      .map((s) => ({ ...s, staffNote: '', by: people.find((p) => p.id === s.studentId)?.name ?? '' }));
    const myGroup = a.groupWork ? groups.find((g) => g.assignmentId === a.id && g.memberIds.includes(ctx.me.id)) ?? null : null;
    const group = myGroup ? { id: myGroup.id, name: myGroup.name, channel: groupChannel(a.cohortId, myGroup.id), members: myGroup.memberIds.map((id) => people.find((p) => p.id === id)?.name ?? 'Classmate') } : null;
    const keyOf = (s: Submission) => s.groupId ?? s.studentId;
    const gallery = a.shareWithClass
      ? subs.filter((s) => s.assignmentId === a.id && !ownIds.has(s.id)).reduce<Submission[]>((acc, s) => {
        const prev = acc.find((x) => keyOf(x) === keyOf(s));
        if (!prev) acc.push(s); else if (s.version > prev.version) acc[acc.indexOf(prev)] = s;
        return acc;
      }, []).map((s) => ({ id: s.id, author: (s.groupId ? groups.find((g) => g.id === s.groupId)?.name : null) ?? people.find((p) => p.id === s.studentId)?.name ?? 'Classmate', link: s.link, text: s.text, fileName: s.fileName, fileMediaId: s.fileMediaId, submittedAt: s.submittedAt }))
      : [];
    const feedbackBy = (pid: string) => people.find((p) => p.id === pid)?.name ?? 'Tutor';
    return { assignment: a, history, state: assignmentState(a, history[0]), gallery, feedbackBy, group, cohortOpen: accessState(ctx.enrolment, ctx.cohort) === 'active' };
  },

  async submit(assignmentId: ID, input: { file?: File | null; link?: string; text?: string }): Promise<Submission> {
    const ctx = await studentContext();
    if (!ctx || accessState(ctx.enrolment, ctx.cohort) !== 'active') throw new AppError('forbidden', 'Your cohort isn’t open, so you can’t hand in work right now.');
    const a = (await aread('assignments')).find((x) => x.id === assignmentId && x.cohortId === ctx.cohort.id);
    if (!a) throw new AppError('not_found', 'That assignment doesn’t exist.');
    const link = input.link?.trim() || null;
    const text = input.text?.trim() || null;
    if (!input.file && !link && !text) throw new AppError('validation', 'Add a file, a link or your answer before handing in.');
    if (link && !/^https:\/\/[^\s]+$/i.test(link)) throw new AppError('validation', 'Paste a full link starting with https://', { link: 'Paste a full link starting with https://' });
    const groups = await aread('groups');
    const group = a.groupWork ? groups.find((g) => g.assignmentId === a.id && g.memberIds.includes(ctx.me.id)) ?? null : null;
    if (a.groupWork && !group) throw new AppError('conflict', 'This is group work and you haven’t been placed in a group yet. Message Esther and she’ll add you.');
    const prev = submissionsFor(ctx.me.id, await aread('submissions'), groups).filter((s) => s.assignmentId === a.id);
    const latest = latestSubmission(prev);
    if (latest && latest.status === 'complete') throw new AppError('conflict', 'This assignment is already marked complete.');
    if (latest && !a.allowResubmit && latest.status !== 'needs_revision') throw new AppError('conflict', 'This assignment can only be handed in once.');
    const file = input.file ? await media.upload(input.file, 'submission') : null;
    const sub: Submission = { id: newId(), assignmentId: a.id, studentId: ctx.me.id, version: (latest?.version ?? 0) + 1, fileMediaId: file?.id ?? null, fileName: file?.filename ?? null, link, text, submittedAt: nowIso(), status: 'submitted', feedback: null, staffNote: '', groupId: group?.id ?? null };
    await aupdate('submissions', (l) => ({ next: [...l, sub], result: undefined }));
    if (group) await notifyPeople(group.memberIds.filter((id) => id !== ctx.me.id), 'deadline', `${ctx.me.name} handed in for ${group.name}`, `“${a.title}” is handed in for your whole group.`, `/learn/assignments/${a.id}`);
    const staff = (await aread('people')).filter((p) => p.role === 'owner' || p.role === 'assistant').map((p) => p.id);
    await notifyPeople(staff, 'community', `${ctx.me.name} handed in “${a.title}”`, 'Ready for your review.', `/desk/assignments/${a.id}`);
    return sub;
  },

  async threads(filter: { lessonId?: ID; q?: string } = {}) {
    const ctx = await studentContext();
    const me = ctx?.me ?? (await requirePerson());
    const cohortId = ctx?.cohort.id;
    const [threads, replies, people, lessons] = await Promise.all([aread('threads'), aread('replies'), aread('people'), aread('lessons')]);
    const q = filter.q?.trim().toLowerCase();
    return threads.filter((t) => (isStaff(me.role) || t.cohortId === cohortId) && !t.hidden && (!filter.lessonId || t.lessonId === filter.lessonId) && (!q || `${t.title} ${t.body}`.toLowerCase().includes(q)))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.lastActivityAt.localeCompare(a.lastActivityAt))
      .map((t) => {
        const author = people.find((p) => p.id === t.authorId);
        const rs = replies.filter((r) => r.threadId === t.id && !r.hidden);
        return { thread: t, author: author ? { name: author.name, role: author.role } : null, replies: rs.length, staffReplied: rs.some((r) => isStaff(people.find((p) => p.id === r.authorId)?.role)), lesson: lessons.find((l) => l.id === t.lessonId)?.title ?? null };
      });
  },

  async thread(threadId: ID) {
    const me = await requirePerson();
    const ctx = await studentContext();
    const t = (await aread('threads')).find((x) => x.id === threadId && !x.hidden);
    if (!t || (!isStaff(me.role) && t.cohortId !== ctx?.cohort.id)) throw new AppError('not_found', 'That discussion doesn’t exist.');
    const [replies, people] = await Promise.all([aread('replies'), aread('people')]);
    const who = (id: ID) => { const p = people.find((x) => x.id === id); return { id, name: p?.name ?? 'Former member', role: p?.role ?? 'student' }; };
    return { thread: t, author: who(t.authorId), replies: replies.filter((r) => r.threadId === t.id && !r.hidden).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((r) => ({ reply: r, author: who(r.authorId) })), canModerate: can(me, 'moderate', await aread('site')), isAuthor: t.authorId === me.id };
  },

  async postThread(input: { title: string; body: string; lessonId?: ID | null }): Promise<Thread> {
    const ctx = await studentContext();
    if (!ctx || accessState(ctx.enrolment, ctx.cohort) !== 'active') throw new AppError('forbidden', 'You can post once your cohort is open.');
    const title = input.title.trim(); const body = input.body.trim();
    const fields: Record<string, string> = {};
    if (title.length < 4) fields.title = 'Give your question a short title.';
    if (body.length < 2) fields.body = 'Write your question.';
    if (Object.keys(fields).length) throw new AppError('validation', 'Check the highlighted fields.', fields);
    await rateLimit(ctx.me.id, 'thread', 5);
    const t: Thread = { id: newId(), cohortId: ctx.cohort.id, lessonId: input.lessonId ?? null, authorId: ctx.me.id, title: title.slice(0, 160), body: body.slice(0, 8000), pinned: false, resolved: false, hidden: false, createdAt: nowIso(), lastActivityAt: nowIso() };
    await aupdate('threads', (l) => ({ next: [t, ...l], result: undefined }));
    const staff = (await aread('people')).filter((p) => isStaff(p.role) && p.role !== 'tutor').map((p) => p.id);
    await notifyPeople(staff, 'community', `New question: ${t.title}`, ctx.me.name, `/learn/community/${t.id}`);
    return t;
  },

  async reply(threadId: ID, body: string): Promise<void> {
    const me = await requirePerson();
    const t = (await aread('threads')).find((x) => x.id === threadId);
    if (!t) throw new AppError('not_found', 'That discussion doesn’t exist.');
    if (!isStaff(me.role)) {
      const e = await activeEnrolment(me.id, t.cohortId);
      const cohort = (await aread('cohorts')).find((c) => c.id === t.cohortId);
      if (accessState(e, cohort) !== 'active') throw new AppError('forbidden', 'You can reply once your cohort is open.');
    }
    if (body.trim().length < 1) throw new AppError('validation', 'Write a reply first.');
    await rateLimit(me.id, 'reply', 20);
    await aupdate('replies', (l) => ({ next: [...l, { id: newId(), threadId, authorId: me.id, body: body.trim().slice(0, 8000), hidden: false, createdAt: nowIso() }], result: undefined }));
    await aupdate('threads', (l) => ({ next: l.map((x) => (x.id === threadId ? { ...x, lastActivityAt: nowIso() } : x)), result: undefined }));
    if (t.authorId !== me.id) await notifyPeople([t.authorId], 'community', `New reply: ${t.title}`, `${me.name} replied`, `/learn/community/${t.id}`);
  },

  async setResolved(threadId: ID, resolved: boolean): Promise<void> {
    const me = await requirePerson();
    const t = (await aread('threads')).find((x) => x.id === threadId);
    if (!t || (t.authorId !== me.id && !can(me, 'moderate', await aread('site')))) throw new AppError('forbidden', 'Only the person who asked, or staff, can do that.');
    await aupdate('threads', (l) => ({ next: l.map((x) => (x.id === threadId ? { ...x, resolved } : x)), result: undefined }));
  },

  async channels() {
    const me = await requirePerson();
    const ctx = await studentContext();
    if (!ctx) return [];
    const [chat, reads, groups, assignments] = await Promise.all([aread('chat'), aread('chatReads'), aread('groups'), aread('assignments')]);
    const list: { id: string; label: string; kind: 'class' | 'dm' | 'group'; sub?: string }[] = [{ id: classChannel(ctx.cohort.id), label: 'Class chat', kind: 'class' }, { id: dmChannel(ctx.cohort.id, me.id), label: 'Message Esther', kind: 'dm' }];
    for (const g of groups.filter((x) => x.cohortId === ctx.cohort.id && x.memberIds.includes(me.id))) {
      list.push({ id: groupChannel(g.cohortId, g.id), label: g.name, kind: 'group', sub: assignments.find((a) => a.id === g.assignmentId)?.title ?? 'Group work' });
    }
    return list.map((c) => {
      const last = reads.find((r) => r.personId === me.id && r.channel === c.id)?.lastReadAt ?? '';
      return { ...c, unread: chat.filter((m) => m.channel === c.id && !m.hidden && m.authorId !== me.id && m.createdAt > last).length };
    });
  },
};

async function rateLimit(personId: ID, kind: 'thread' | 'reply' | 'chat', perTenMinutes: number) {
  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const [threads, replies, chat] = await Promise.all([aread('threads'), aread('replies'), aread('chat')]);
  const n = kind === 'thread' ? threads.filter((t) => t.authorId === personId && t.createdAt > since).length
    : kind === 'reply' ? replies.filter((r) => r.authorId === personId && r.createdAt > since).length
      : chat.filter((m) => m.authorId === personId && m.createdAt > since).length;
  if (n >= perTenMinutes) throw new AppError('rate_limited', 'You’re posting very quickly. Wait a few minutes and try again.');
}

// ------------------------------------------------------------------ student stories
/** Enrolled students (current or past) can read and write stories. */
async function canReadStories(me: Person): Promise<boolean> {
  if (isStaff(me.role)) return true;
  return (await aread('enrolments')).some((e) => e.studentId === me.id && e.status === 'active');
}
const slugify = (t: string) => t.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').slice(0, 60) || 'story';
function storyCard(p: StoryPost, people: Person[], comments: StoryComment[], meId?: ID) {
  const a = people.find((x) => x.id === p.authorId);
  const text = p.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return {
    post: p, author: { id: p.authorId, name: a?.name ?? 'Former student', headline: a?.headline ?? '' },
    excerpt: text.slice(0, 180) + (text.length > 180 ? '…' : ''), minutes: Math.max(1, Math.round(wordCount(text) / 200)),
    comments: comments.filter((c) => c.postId === p.id && !c.hidden).length, applauded: !!meId && p.applause.includes(meId),
  };
}

export const stories = {
  /** Published stories, newest first. "class" limits to the reader's own cohort. */
  async feed(scope: 'everyone' | 'class' = 'everyone') {
    const me = await requirePerson();
    if (!(await canReadStories(me))) throw new AppError('forbidden', 'Stories open once you’re enrolled.');
    const ctx = await studentContext();
    const [list, people, comments] = await Promise.all([aread('stories'), aread('people'), aread('storyComments')]);
    return list.filter((p) => p.status === 'published' && (scope === 'everyone' || p.cohortId === ctx?.cohort.id))
      .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')).map((p) => storyCard(p, people, comments, me.id));
  },
  async mine() {
    const me = await requirePerson();
    const [list, people, comments] = await Promise.all([aread('stories'), aread('people'), aread('storyComments')]);
    return list.filter((p) => p.authorId === me.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((p) => storyCard(p, people, comments, me.id));
  },
  async get(id: ID) {
    const me = await requirePerson();
    const [list, people, comments] = await Promise.all([aread('stories'), aread('people'), aread('storyComments')]);
    const p = list.find((x) => x.id === id);
    const mineOrStaff = !!p && (p.authorId === me.id || isStaff(me.role));
    if (!p || (!mineOrStaff && !(p.status === 'published' && (await canReadStories(me))))) throw new AppError('not_found', 'That story isn’t available.');
    const visible = mineOrStaff ? p : { ...p, reviewNote: '' };
    return {
      ...storyCard(visible, people, comments, me.id), isAuthor: p.authorId === me.id, canModerate: can(me, 'moderate', await aread('site')),
      thread: comments.filter((c) => c.postId === id && !c.hidden).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((c) => {
        const a = people.find((x) => x.id === c.authorId);
        return { comment: c, author: { name: a?.name ?? 'Former student', role: a?.role ?? 'student' } };
      }),
    };
  },
  /** Creates or updates the author's own post. Editing a published post sends it back for review. */
  async save(input: { id?: ID; title: string; html: string; coverMediaId?: ID | null; allowPublic: boolean; publicName: 'full' | 'first' }): Promise<StoryPost> {
    const me = await requirePerson();
    const ctx = await studentContext();
    if (!ctx || accessState(ctx.enrolment, ctx.cohort) !== 'active') throw new AppError('forbidden', 'You can write stories while your cohort is open.');
    const title = input.title.trim();
    if (title.length < 4) throw new AppError('validation', 'Give your story a title.', { title: 'Give your story a title.' });
    return aupdate('stories', (l) => {
      const i = input.id ? l.findIndex((p) => p.id === input.id) : -1;
      if (i >= 0 && l[i].authorId !== me.id) throw new AppError('forbidden', 'You can only edit your own stories.');
      const prev = i >= 0 ? l[i] : null;
      const backToReview = prev && (prev.status === 'published' || prev.status === 'pending');
      const rec: StoryPost = {
        id: prev?.id ?? newId(), cohortId: prev?.cohortId ?? ctx.cohort.id, authorId: me.id, title: title.slice(0, 140), slug: `${slugify(title)}-${(prev?.id ?? newId()).slice(0, 6)}`,
        html: input.html, coverMediaId: input.coverMediaId ?? null, status: backToReview ? 'pending' : prev?.status === 'changes' || prev?.status === 'declined' ? prev.status : prev?.status ?? 'draft',
        reviewNote: prev?.reviewNote ?? '', allowPublic: input.allowPublic, featured: !!prev?.featured && input.allowPublic && !backToReview, publicName: input.publicName,
        applause: prev?.applause ?? [], submittedAt: backToReview ? nowIso() : prev?.submittedAt ?? null, publishedAt: backToReview ? null : prev?.publishedAt ?? null,
        reviewedBy: prev?.reviewedBy ?? null, createdAt: prev?.createdAt ?? nowIso(), updatedAt: nowIso(),
      };
      if (i >= 0) l[i] = rec; else l.unshift(rec);
      return { next: l, result: rec };
    });
  },
  async submit(id: ID): Promise<void> {
    const me = await requirePerson();
    const p = (await aread('stories')).find((x) => x.id === id && x.authorId === me.id);
    if (!p) throw new AppError('not_found', 'That story doesn’t exist.');
    if (wordCount(p.html.replace(/<[^>]+>/g, ' ')) < 40) throw new AppError('validation', 'Write at least 40 words before sending it to Esther.');
    await aupdate('stories', (l) => ({ next: l.map((x) => (x.id === id ? { ...x, status: 'pending', submittedAt: nowIso(), updatedAt: nowIso() } : x)), result: undefined }));
    const staff = (await aread('people')).filter((x) => x.role === 'owner' || x.role === 'admin').map((x) => x.id);
    await notifyPeople(staff, 'community', `New story to review: ${p.title}`, me.name, `/desk/stories?s=${id}`);
  },
  async remove(id: ID): Promise<void> {
    const me = await requirePerson();
    const p = (await aread('stories')).find((x) => x.id === id);
    if (!p || (p.authorId !== me.id && !can(me, 'moderate', await aread('site')))) throw new AppError('forbidden', 'You can only delete your own stories.');
    await aupdate('stories', (l) => ({ next: l.filter((x) => x.id !== id), result: undefined }));
  },
  async applaud(id: ID): Promise<void> {
    const me = await requirePerson();
    if (!(await canReadStories(me))) throw new AppError('forbidden', 'Stories open once you’re enrolled.');
    await aupdate('stories', (l) => ({ next: l.map((x) => (x.id === id && x.status === 'published' ? { ...x, applause: x.applause.includes(me.id) ? x.applause.filter((a) => a !== me.id) : [...x.applause, me.id] } : x)), result: undefined }));
  },
  async comment(id: ID, body: string): Promise<void> {
    const me = await requirePerson();
    const p = (await aread('stories')).find((x) => x.id === id && x.status === 'published');
    if (!p || !(await canReadStories(me))) throw new AppError('forbidden', 'You can’t comment on this story.');
    const text = body.trim();
    if (!text) throw new AppError('validation', 'Write a comment first.');
    await rateLimit(me.id, 'reply', 20);
    await aupdate('storyComments', (l) => ({ next: [...l, { id: newId(), postId: id, authorId: me.id, body: text.slice(0, 2000), hidden: false, createdAt: nowIso() }], result: undefined }));
    if (p.authorId !== me.id) await notifyPeople([p.authorId], 'community', `${me.name} commented on “${p.title}”`, text.slice(0, 80), `/learn/stories/${id}`);
  },
  async hideComment(commentId: ID): Promise<void> {
    const me = await requirePerm('moderate');
    await aupdate('storyComments', (l) => ({ next: l.map((c) => (c.id === commentId ? { ...c, hidden: true } : c)), result: undefined }));
    await audit(me.id, 'hid a story comment', commentId);
  },

  // ---- Esther's review
  async queue(filter: 'pending' | 'published' | 'all' = 'pending') {
    await requirePerm('moderate');
    const [list, people, comments] = await Promise.all([aread('stories'), aread('people'), aread('storyComments')]);
    return list.filter((p) => p.status !== 'draft' && (filter === 'all' || (filter === 'pending' ? p.status === 'pending' : p.status === 'published')))
      .sort((a, b) => (b.submittedAt ?? b.updatedAt).localeCompare(a.submittedAt ?? a.updatedAt)).map((p) => storyCard(p, people, comments));
  },
  async review(id: ID, decision: 'publish' | 'feature' | 'changes' | 'decline', note = ''): Promise<void> {
    const me = await requirePerm('moderate');
    const p = (await aread('stories')).find((x) => x.id === id);
    if (!p) throw new AppError('not_found', 'That story doesn’t exist.');
    if ((decision === 'changes' || decision === 'decline') && note.trim().length < 5) throw new AppError('validation', 'Add a short note so the student knows what to do.');
    if (decision === 'feature' && !p.allowPublic) throw new AppError('forbidden', 'The student didn’t agree to share this publicly, so it can only go on the class feed.');
    const status = decision === 'changes' ? 'changes' : decision === 'decline' ? 'declined' : 'published';
    await aupdate('stories', (l) => ({ next: l.map((x) => (x.id === id ? { ...x, status, featured: decision === 'feature' ? true : decision === 'publish' ? false : x.featured && status === 'published', reviewNote: note.trim(), reviewedBy: me.id, publishedAt: status === 'published' ? x.publishedAt ?? nowIso() : null, updatedAt: nowIso() } : x)), result: undefined }));
    const msg = decision === 'feature' ? ['Your story is published, and featured on the website!', 'Thank you for sharing it.']
      : decision === 'publish' ? ['Your story is published', 'Your classmates can read it now.']
        : decision === 'changes' ? ['Esther suggested a few changes to your story', note.trim().slice(0, 90)] : ['Your story wasn’t published', note.trim().slice(0, 90)];
    await notifyPeople([p.authorId], 'feedback', msg[0], msg[1], `/learn/stories/${id}`);
    await audit(me.id, `story ${decision}`, p.title);
  },
  async setFeatured(id: ID, featured: boolean): Promise<void> {
    const me = await requirePerm('moderate');
    const p = (await aread('stories')).find((x) => x.id === id);
    if (!p || p.status !== 'published') throw new AppError('conflict', 'Only published stories can be featured.');
    if (featured && !p.allowPublic) throw new AppError('forbidden', 'The student didn’t agree to share this publicly.');
    await aupdate('stories', (l) => ({ next: l.map((x) => (x.id === id ? { ...x, featured } : x)), result: undefined }));
    await audit(me.id, featured ? 'featured story' : 'unfeatured story', p.title);
  },

  // ---- public website (no sign-in)
  async publicList() {
    const [list, people] = await Promise.all([aread('stories'), aread('people')]);
    return list.filter((p) => p.status === 'published' && p.featured && p.allowPublic).sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')).map((p) => publicStory(p, people));
  },
  async publicGet(slug: string) {
    const [list, people] = await Promise.all([aread('stories'), aread('people')]);
    const p = list.find((x) => x.slug === slug && x.status === 'published' && x.featured && x.allowPublic);
    if (!p) throw new AppError('not_found', 'That story isn’t available.');
    return { ...publicStory(p, people), html: p.html };
  },
};
function publicStory(p: StoryPost, people: Person[]) {
  const a = people.find((x) => x.id === p.authorId);
  const name = a ? (p.publicName === 'first' ? a.name.split(' ')[0] : a.name) : 'A student';
  const text = p.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  // Only what the student agreed to share: no email, no class details.
  return { id: p.id, slug: p.slug, title: p.title, author: name, coverMediaId: p.coverMediaId, publishedAt: p.publishedAt, excerpt: text.slice(0, 200) + (text.length > 200 ? '…' : ''), minutes: Math.max(1, Math.round(wordCount(text) / 200)) };
}

// ------------------------------------------------------------------ chat (students and staff)
async function canUseChannel(me: Person, channel: string): Promise<boolean> {
  const [kind, cohortId, studentId] = channel.split(':');
  if (isStaff(me.role)) return can(me, 'message', await aread('site')) || me.role === 'owner';
  const e = await activeEnrolment(me.id, cohortId);
  const cohort = (await aread('cohorts')).find((c) => c.id === cohortId);
  if (accessState(e, cohort) !== 'active' && accessState(e, cohort) !== 'expired') return false;
  if (kind === 'group') return (await aread('groups')).some((g) => g.id === studentId && g.cohortId === cohortId && g.memberIds.includes(me.id));
  return kind === 'class' || (kind === 'dm' && studentId === me.id);
}

export const chat = {
  async messages(channel: string) {
    const me = await requirePerson();
    if (!(await canUseChannel(me, channel))) throw new AppError('forbidden', 'You can’t open this conversation.');
    const [list, people, reads] = await Promise.all([aread('chat'), aread('people'), aread('chatReads')]);
    // Only record "read" when there is something new, so opening a chat never loops.
    const lastRead = reads.find((r) => r.personId === me.id && r.channel === channel)?.lastReadAt ?? '';
    const newest = list.filter((m) => m.channel === channel && !m.hidden).reduce((a, m) => (m.createdAt > a ? m.createdAt : a), '');
    if (newest > lastRead || !lastRead) await aupdate('chatReads', (l) => {
      const i = l.findIndex((r) => r.personId === me.id && r.channel === channel);
      const rec = { id: `${me.id}:${channel}`, personId: me.id, channel, lastReadAt: nowIso() };
      if (i >= 0) l[i] = rec; else l.push(rec);
      return { next: l, result: undefined };
    });
    return list.filter((m) => m.channel === channel && !m.hidden).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(-300).map((m) => {
      const p = people.find((x) => x.id === m.authorId);
      return { message: m, author: { id: m.authorId, name: p?.name ?? 'Former member', role: p?.role ?? 'student' }, mine: m.authorId === me.id };
    });
  },

  async send(channel: string, body: string): Promise<void> {
    const me = await requirePerson();
    if (!(await canUseChannel(me, channel))) throw new AppError('forbidden', 'You can’t send messages here.');
    const [kind, cohortId, studentId] = channel.split(':');
    if (!isStaff(me.role)) {
      const cohort = (await aread('cohorts')).find((c) => c.id === cohortId);
      if (accessState(await activeEnrolment(me.id, cohortId), cohort) !== 'active') throw new AppError('forbidden', 'This cohort has ended, so messages are read-only.');
    }
    const text = body.trim();
    if (!text) return;
    await rateLimit(me.id, 'chat', 30);
    await aupdate('chat', (l) => ({ next: [...l, { id: newId(), channel, authorId: me.id, body: text.slice(0, 4000), createdAt: nowIso(), hidden: false }], result: undefined }));
    if (kind === 'group') {
      const g = (await aread('groups')).find((x) => x.id === studentId);
      if (g) await notifyPeople(g.memberIds.filter((id) => id !== me.id), 'message', `${g.name}: new message from ${me.name}`, text.slice(0, 80), `/learn/messages?c=${encodeURIComponent(channel)}`);
    }
    if (kind === 'dm') {
      const to = isStaff(me.role) ? [studentId] : (await aread('people')).filter((p) => p.role === 'owner').map((p) => p.id);
      await notifyPeople(to, 'message', `New message from ${me.name}`, text.slice(0, 80), isStaff(me.role) ? '/learn/messages?c=dm' : `/desk/messages?c=${encodeURIComponent(channel)}`);
    }
  },

  async hide(messageId: ID): Promise<void> {
    const me = await requirePerm('moderate');
    await aupdate('chat', (l) => ({ next: l.map((m) => (m.id === messageId ? { ...m, hidden: true } : m)), result: undefined }));
    await audit(me.id, 'hid a chat message', messageId);
  },
};

// ------------------------------------------------------------------ notifications, announcements, writing, progress
export const inbox = {
  async notifications() {
    const me = await requirePerson();
    return (await aread('notifications')).filter((n) => n.personId === me.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100);
  },
  async unread(): Promise<number> {
    const me = await sessionPerson();
    if (!me) return 0;
    return (await aread('notifications')).filter((n) => n.personId === me.id && !n.readAt).length;
  },
  async markRead(ids: ID[] | 'all'): Promise<void> {
    const me = await requirePerson();
    await aupdate('notifications', (l) => ({ next: l.map((n) => (n.personId === me.id && !n.readAt && (ids === 'all' || ids.includes(n.id)) ? { ...n, readAt: nowIso() } : n)), result: undefined }));
  },
  async announcements(): Promise<(Announcement & { authorName: string })[]> {
    const ctx = await studentContext();
    if (!ctx) return [];
    const people = await aread('people');
    return (await aread('announcements')).filter((a) => a.cohortId === ctx.cohort.id).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt)).map((a) => ({ ...a, authorName: people.find((p) => p.id === a.authorId)?.name ?? 'Academy' }));
  },
};

export const writing = {
  async prompts(): Promise<Prompt[]> {
    const ctx = await studentContext();
    if (!ctx) return [];
    const w = Math.max(1, currentWeekIndex(ctx.cohort));
    return (await aread('prompts')).filter((p) => p.cohortId === ctx.cohort.id && p.weekIndex <= w).sort((a, b) => b.weekIndex - a.weekIndex);
  },
  async drafts(): Promise<Draft[]> {
    const me = await requirePerson();
    return (await aread('drafts')).filter((d) => d.studentId === me.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },
  async draft(draftId: ID): Promise<Draft> {
    const me = await requirePerson();
    const d = (await aread('drafts')).find((x) => x.id === draftId && x.studentId === me.id);
    if (!d) throw new AppError('not_found', 'That draft doesn’t exist.');
    return d;
  },
  async create(promptId: ID | null, title = ''): Promise<Draft> {
    const me = await requirePerson();
    const prompt = promptId ? (await aread('prompts')).find((p) => p.id === promptId) : null;
    const d: Draft = { id: newId(), studentId: me.id, promptId, title: title || (prompt ? `Prompt: week ${prompt.weekIndex}` : 'Untitled draft'), html: '', wordCount: 0, createdAt: nowIso(), updatedAt: nowIso() };
    await aupdate('drafts', (l) => ({ next: [d, ...l], result: undefined }));
    return d;
  },
  async save(draftId: ID, patch: { title?: string; html?: string; text?: string }): Promise<Draft> {
    const me = await requirePerson();
    return aupdate('drafts', (l) => {
      const i = l.findIndex((d) => d.id === draftId && d.studentId === me.id);
      if (i < 0) throw new AppError('not_found', 'That draft doesn’t exist.');
      l[i] = { ...l[i], title: patch.title ?? l[i].title, html: patch.html ?? l[i].html, wordCount: patch.text !== undefined ? wordCount(patch.text) : l[i].wordCount, updatedAt: nowIso() };
      return { next: l, result: l[i] };
    });
  },
  async remove(draftId: ID): Promise<void> {
    const me = await requirePerson();
    await aupdate('drafts', (l) => ({ next: l.filter((d) => !(d.id === draftId && d.studentId === me.id)), result: undefined }));
  },
  async logFocus(minutes: number): Promise<void> {
    const me = await requirePerson();
    if (minutes < 1) return;
    await aupdate('focus', (l) => ({ next: [{ id: newId(), studentId: me.id, minutes: Math.round(minutes), endedAt: nowIso() }, ...l].slice(0, 1000), result: undefined }));
  },
  async focusMinutesThisWeek(): Promise<number> {
    const me = await requirePerson();
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    return (await aread('focus')).filter((f) => f.studentId === me.id && f.endedAt > since).reduce((s, f) => s + f.minutes, 0);
  },
};

export const roadmap = {
  async mine() {
    const ctx = await studentContext();
    if (!ctx) return null;
    const course = await courseFor(ctx);
    const [assignments, subs, certs, site, groups] = await Promise.all([aread('assignments'), aread('submissions'), aread('certificates'), aread('site'), aread('groups')]);
    const myAssign = assignments.filter((a) => a.cohortId === ctx.cohort.id);
    const mySubs = submissionsFor(ctx.me.id, subs, groups);
    const weeks = course.map((w) => {
      const done = w.lessons.filter((l) => l.complete).length;
      const work = myAssign.filter((a) => a.weekId === w.week.id).map((a) => ({ assignment: a, state: assignmentState(a, latestSubmission(mySubs.filter((s) => s.assignmentId === a.id))) }));
      return { week: w.week, releaseAt: w.releaseAt, open: w.lessons.some((l) => l.open), lessons: w.lessons.length, done, work };
    });
    const elig = certificateEligibility({ lessons: course.flatMap((w) => w.lessons.map((l) => l.lesson)), progress: (await aread('progress')).filter((p) => p.studentId === ctx.me.id), assignments: myAssign, submissions: mySubs });
    const cert = certs.find((c) => c.studentId === ctx.me.id && c.cohortId === ctx.cohort.id && !c.revokedAt) ?? null;
    return { cohort: ctx.cohort, weekNow: currentWeekIndex(ctx.cohort), weeks, eligibility: elig, certificate: cert, rules: site?.certificateRules ?? '', goals: ctx.me.goals, me: toPublic(ctx.me) };
  },
};

// ------------------------------------------------------------------ desk (staff)
export interface StudentRow { person: PublicPerson; enrolment: Enrolment | null; completed: number; total: number; lastActive: string | null; handedIn: number; overdue: number; needsAttention: boolean }

export const desk = {
  async me(): Promise<{ me: PublicPerson; perms: Record<Permission, boolean> } | null> {
    const p = await sessionPerson();
    if (!p || !isStaff(p.role)) return null;
    const site = await aread('site');
    const all: Permission[] = ['desk', 'cohorts', 'lessons', 'enrol', 'review', 'moderate', 'message', 'announce', 'payments', 'team', 'site', 'certificates'];
    return { me: toPublic(p), perms: Object.fromEntries(all.map((k) => [k, can(p, k, site)])) as Record<Permission, boolean> };
  },

  async overview(cohortId?: ID) {
    await requirePerm('desk');
    const cohorts = await aread('cohorts');
    const cohort = cohorts.find((c) => c.id === cohortId) ?? cohorts.find((c) => cohortPhase(c) === 'running') ?? cohorts[0];
    const [subs, assignments, threads, replies, people, chatList, reads, payments, enrols, weeks] = await Promise.all([
      aread('submissions'), aread('assignments'), aread('threads'), aread('replies'), aread('people'), aread('chat'), aread('chatReads'), aread('payments'), aread('enrolments'), aread('weeks'),
    ]);
    const me = (await sessionPerson())!;
    const asg = assignments.filter((a) => a.cohortId === cohort.id);
    const latestBy = new Map<string, Submission>();
    for (const s of subs) { const k = `${s.assignmentId}:${s.studentId}`; const prev = latestBy.get(k); if (!prev || s.version > prev.version) latestBy.set(k, s); }
    const toReview = [...latestBy.values()].filter((s) => s.status === 'submitted' && asg.some((a) => a.id === s.assignmentId)).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
    const unanswered = threads.filter((t) => t.cohortId === cohort.id && !t.hidden && !t.resolved && !t.pinned && !isStaff(people.find((p) => p.id === t.authorId)?.role) && !replies.some((r) => r.threadId === t.id && isStaff(people.find((p) => p.id === r.authorId)?.role)));
    const dmUnread = chatList.filter((m) => m.channel.startsWith(`dm:${cohort.id}:`) && !m.hidden && !isStaff(people.find((p) => p.id === m.authorId)?.role) && m.createdAt > (reads.find((r) => r.personId === me.id && r.channel === m.channel)?.lastReadAt ?? '')).length;
    const students = await desk.students(cohort.id);
    const upcoming = weeks.filter((w) => w.cohortId === cohort.id).map((w) => ({ week: w, at: weekReleaseAt(cohort, w).toISOString() })).filter((x) => x.at > nowIso()).sort((a, b) => a.at.localeCompare(b.at)).slice(0, 2);
    return {
      cohort, cohorts, weekNow: currentWeekIndex(cohort), totalWeeks: weeks.filter((w) => w.cohortId === cohort.id).length,
      toReview: toReview.slice(0, 6).map((s) => ({ submission: s, assignment: asg.find((a) => a.id === s.assignmentId)!, student: people.find((p) => p.id === s.studentId)?.name ?? 'Student' })),
      toReviewCount: toReview.length, unanswered: unanswered.slice(0, 5), unansweredCount: unanswered.length, dmUnread,
      attention: students.filter((s) => s.needsAttention).slice(0, 6), studentCount: students.filter((s) => s.enrolment?.status === 'active').length,
      recentEnrolments: enrols.filter((e) => e.cohortId === cohort.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4).map((e) => ({ enrolment: e, name: people.find((p) => p.id === e.studentId)?.name ?? 'Student' })),
      pendingPayments: payments.filter((p) => p.status === 'pending').length, upcoming,
    };
  },

  // ---- cohorts
  async cohorts() {
    await requirePerm('desk');
    const [cohorts, enrols] = await Promise.all([aread('cohorts'), aread('enrolments')]);
    return cohorts.sort((a, b) => b.startDate.localeCompare(a.startDate)).map((c) => ({ cohort: c, phase: cohortPhase(c), students: enrols.filter((e) => e.cohortId === c.id && e.status === 'active').length }));
  },
  async saveCohort(input: Partial<Cohort> & { name: string; startDate: string; endDate: string }, copyFrom?: ID | null): Promise<Cohort> {
    const me = await requirePerm('cohorts');
    const fields: Record<string, string> = {};
    if (input.name.trim().length < 3) fields.name = 'Give the cohort a name.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) fields.startDate = 'Choose a start date.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.endDate)) fields.endDate = 'Choose an end date.';
    else if (input.endDate <= input.startDate) fields.endDate = 'The end date must be after the start date.';
    if (input.priceNGN != null && (input.priceNGN < 0 || !Number.isFinite(input.priceNGN))) fields.priceNGN = 'Enter a price.';
    if (Object.keys(fields).length) throw new AppError('validation', 'Check the highlighted fields.', fields);
    const programmeId = (await aread('programmes'))[0].id;
    const saved = await aupdate('cohorts', (l) => {
      if (input.id) {
        const i = l.findIndex((c) => c.id === input.id);
        l[i] = { ...l[i], ...input, name: input.name.trim() };
        return { next: l, result: l[i] };
      }
      const c: Cohort = { id: newId(), programmeId, name: input.name.trim(), startDate: input.startDate, endDate: input.endDate, enrolOpen: input.enrolOpen ?? false, capacity: input.capacity ?? 30, priceNGN: input.priceNGN ?? 25000, priceUSD: input.priceUSD ?? null, status: input.status ?? 'draft', releaseHour: input.releaseHour ?? 8, createdAt: nowIso() };
      return { next: [...l, c], result: c };
    });
    if (!input.id && copyFrom) await desk.copyCurriculum(copyFrom, saved.id);
    await audit(me.id, input.id ? 'updated cohort' : 'created cohort', saved.name);
    return saved;
  },
  /** Copies weeks, lessons, assignments and prompts into a new cohort, so past cohorts never change. */
  async copyCurriculum(fromId: ID, toId: ID): Promise<void> {
    await requirePerm('cohorts');
    const [weeks, lessons, assignments, prompts, cohorts] = await Promise.all([aread('weeks'), aread('lessons'), aread('assignments'), aread('prompts'), aread('cohorts')]);
    const to = cohorts.find((c) => c.id === toId)!;
    const map = new Map<string, string>();
    const newWeeks = weeks.filter((w) => w.cohortId === fromId).map((w) => { const nid = newId(); map.set(w.id, nid); return { ...w, id: nid, cohortId: toId, releaseOverride: null }; });
    const newLessons = lessons.filter((l) => l.cohortId === fromId).map((l) => ({ ...l, id: newId(), cohortId: toId, weekId: map.get(l.weekId)!, updatedAt: nowIso() }));
    const newAssign = assignments.filter((a) => a.cohortId === fromId).map((a) => {
      const w = newWeeks.find((x) => x.id === map.get(a.weekId ?? ''));
      const due = w ? new Date(weekReleaseAt(to, w).getTime() + 6 * 86_400_000 + 12 * 3_600_000).toISOString() : a.dueAt;
      return { ...a, id: newId(), cohortId: toId, weekId: a.weekId ? map.get(a.weekId) ?? null : null, dueAt: due, createdAt: nowIso() };
    });
    await aupdate('weeks', (l) => ({ next: [...l, ...newWeeks], result: undefined }));
    await aupdate('lessons', (l) => ({ next: [...l, ...newLessons], result: undefined }));
    await aupdate('assignments', (l) => ({ next: [...l, ...newAssign], result: undefined }));
    await aupdate('prompts', (l) => ({ next: [...l, ...prompts.filter((p) => p.cohortId === fromId).map((p) => ({ ...p, id: newId(), cohortId: toId, createdAt: nowIso() }))], result: undefined }));
  },

  // ---- curriculum
  async curriculum(cohortId: ID) {
    await requirePerm('desk');
    const [cohort, weeks, lessons, assignments, progress, enrols] = await Promise.all([catalog.cohort(cohortId), aread('weeks'), aread('lessons'), aread('assignments'), aread('progress'), aread('enrolments')]);
    if (!cohort) throw new AppError('not_found', 'That cohort doesn’t exist.');
    const studentIds = enrols.filter((e) => e.cohortId === cohortId && e.status === 'active').map((e) => e.studentId);
    return {
      cohort,
      weeks: weeks.filter((w) => w.cohortId === cohortId).sort((a, b) => a.index - b.index).map((w) => ({
        week: w, releaseAt: weekReleaseAt(cohort, w).toISOString(), released: weekReleaseAt(cohort, w) <= new Date(),
        lessons: lessons.filter((l) => l.weekId === w.id).sort((a, b) => a.order - b.order).map((l) => ({ lesson: l, watched: progress.filter((p) => p.lessonId === l.id && studentIds.includes(p.studentId) && isLessonComplete(p, l)).length })),
        assignments: assignments.filter((a) => a.weekId === w.id),
      })),
      students: studentIds.length,
    };
  },
  async saveWeek(input: Partial<Week> & { cohortId: ID }): Promise<Week> {
    const me = await requirePerm('lessons');
    const saved = await aupdate('weeks', (l) => {
      if (input.id) { const i = l.findIndex((w) => w.id === input.id); l[i] = { ...l[i], ...input }; return { next: l, result: l[i] }; }
      const index = Math.max(0, ...l.filter((w) => w.cohortId === input.cohortId).map((w) => w.index)) + 1;
      const w: Week = { id: newId(), cohortId: input.cohortId, index, title: input.title?.trim() || `Week ${index}`, summary: input.summary ?? '', courseCode: input.courseCode ?? 'CCC 102', releaseOverride: null, hidden: false, workDue: '' };
      return { next: [...l, w], result: w };
    });
    await audit(me.id, input.id ? 'updated week' : 'added week', saved.title);
    return saved;
  },
  async moveWeek(weekId: ID, dir: -1 | 1): Promise<void> {
    await requirePerm('lessons');
    await aupdate('weeks', (l) => {
      const w = l.find((x) => x.id === weekId)!; const other = l.find((x) => x.cohortId === w.cohortId && x.index === w.index + dir);
      if (other) { other.index -= dir; w.index += dir; }
      return { next: l, result: undefined };
    });
  },
  async deleteWeek(weekId: ID): Promise<void> {
    const me = await requirePerm('lessons');
    const lessons = (await aread('lessons')).filter((l) => l.weekId === weekId);
    if (lessons.length) throw new AppError('conflict', 'Move or delete this week’s lessons first.');
    await aupdate('weeks', (l) => {
      const w = l.find((x) => x.id === weekId)!;
      return { next: l.filter((x) => x.id !== weekId).map((x) => (x.cohortId === w.cohortId && x.index > w.index ? { ...x, index: x.index - 1 } : x)), result: undefined };
    });
    await audit(me.id, 'deleted week', weekId);
  },
  async lesson(lessonId: ID) {
    await requirePerm('desk');
    const l = (await aread('lessons')).find((x) => x.id === lessonId);
    if (!l) throw new AppError('not_found', 'That lesson doesn’t exist.');
    const [week, cohort] = await Promise.all([aread('weeks').then((w) => w.find((x) => x.id === l.weekId)!), catalog.cohort(l.cohortId)]);
    return { lesson: l, week, cohort: cohort!, video: await media.info(l.videoMediaId), audio: await media.info(l.audioMediaId), resources: await Promise.all(l.resources.map(async (r) => ({ ...r, info: await media.info(r.mediaId) }))) };
  },
  async saveLesson(input: Partial<Lesson> & { weekId: ID }): Promise<Lesson> {
    const me = await requirePerm('lessons');
    if (input.title !== undefined && input.title.trim().length < 2) throw new AppError('validation', 'Give the lesson a title.', { title: 'Give the lesson a title.' });
    for (const link of input.links ?? []) if (!/^https:\/\//i.test(link.url)) throw new AppError('validation', `“${link.label || link.url}” needs a full link starting with https://`);
    const week = (await aread('weeks')).find((w) => w.id === input.weekId)!;
    const saved = await aupdate('lessons', (l) => {
      if (input.id) { const i = l.findIndex((x) => x.id === input.id); l[i] = { ...l[i], ...input, updatedAt: nowIso() }; return { next: l, result: l[i] }; }
      const order = Math.max(0, ...l.filter((x) => x.weekId === input.weekId).map((x) => x.order)) + 1;
      const rec: Lesson = { id: newId(), cohortId: week.cohortId, order, title: input.title?.trim() || 'New lesson', summary: '', objectives: [], videoMediaId: null, audioMediaId: null, videoUrl: null, audioUrl: null, durationSec: 0, materialsHtml: '', caseScenarioHtml: '', links: [], resources: [], transcript: '', status: 'draft', hidden: false, updatedAt: nowIso(), ...input };
      return { next: [...l, rec], result: rec };
    });
    await audit(me.id, input.id ? 'updated lesson' : 'added lesson', saved.title);
    return saved;
  },
  async moveLesson(lessonId: ID, dir: -1 | 1): Promise<void> {
    await requirePerm('lessons');
    await aupdate('lessons', (l) => {
      const x = l.find((y) => y.id === lessonId)!; const other = l.find((y) => y.weekId === x.weekId && y.order === x.order + dir);
      if (other) { other.order -= dir; x.order += dir; }
      return { next: l, result: undefined };
    });
  },
  async deleteLesson(lessonId: ID): Promise<void> {
    const me = await requirePerm('lessons');
    await aupdate('lessons', (l) => ({ next: l.filter((x) => x.id !== lessonId), result: undefined }));
    await audit(me.id, 'deleted lesson', lessonId);
  },

  // ---- students
  async students(cohortId?: ID): Promise<StudentRow[]> {
    await requirePerm('desk');
    const [people, enrols, lessons, progress, assignments, subs, groups] = await Promise.all([aread('people'), aread('enrolments'), aread('lessons'), aread('progress'), aread('assignments'), aread('submissions'), aread('groups')]);
    const now = new Date();
    return people.filter((p) => p.role === 'student').map((p) => {
      const e = enrols.filter((x) => x.studentId === p.id && (!cohortId || x.cohortId === cohortId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
      const ls = lessons.filter((l) => l.cohortId === e?.cohortId && l.status === 'published' && !l.hidden);
      const mine = progress.filter((x) => x.studentId === p.id);
      const completed = ls.filter((l) => isLessonComplete(mine.find((x) => x.lessonId === l.id), l)).length;
      const asg = assignments.filter((a) => a.cohortId === e?.cohortId);
      const mySubs = submissionsFor(p.id, subs, groups);
      const handedIn = asg.filter((a) => mySubs.some((s) => s.assignmentId === a.id)).length;
      const overdue = asg.filter((a) => new Date(a.dueAt) < now && !mySubs.some((s) => s.assignmentId === a.id)).length;
      const lastActive = mine.map((x) => x.lastOpenedAt).sort().reverse()[0] ?? null;
      const idle = !lastActive || now.getTime() - new Date(lastActive).getTime() > 7 * 86_400_000;
      return { person: toPublic(p), enrolment: e, completed, total: ls.length, lastActive, handedIn, overdue, needsAttention: e?.status === 'active' && (overdue >= 2 || idle) };
    }).filter((r) => !cohortId || r.enrolment).sort((a, b) => Number(b.needsAttention) - Number(a.needsAttention) || a.person.name.localeCompare(b.person.name));
  },
  async student(personId: ID) {
    await requirePerm('desk');
    const [people, enrols, cohorts, payments, subs, assignments] = await Promise.all([aread('people'), aread('enrolments'), aread('cohorts'), aread('payments'), aread('submissions'), aread('assignments')]);
    const p = people.find((x) => x.id === personId && x.role === 'student');
    if (!p) throw new AppError('not_found', 'That student doesn’t exist.');
    const rows = await desk.students();
    return {
      person: toPublic(p), row: rows.find((r) => r.person.id === personId)!,
      enrolments: enrols.filter((e) => e.studentId === personId).map((e) => ({ enrolment: e, cohort: cohorts.find((c) => c.id === e.cohortId)!, enrolledBy: people.find((x) => x.id === e.enrolledBy)?.name ?? null })),
      payments: payments.filter((x) => x.studentId === personId),
      submissions: submissionsFor(personId, subs, await aread('groups')).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)).map((s) => ({ submission: s, assignment: assignments.find((a) => a.id === s.assignmentId)! })),
    };
  },
  /** Adds a student who paid directly. Recorded as a manual enrolment, never as an online payment. */
  async enrolManually(input: { name: string; email: string; cohortId: ID; note: string }): Promise<void> {
    const me = await requirePerm('enrol');
    const email = input.email.trim().toLowerCase();
    const fields: Record<string, string> = {};
    if (input.name.trim().length < 2) fields.name = 'Enter the student’s name.';
    if (!validEmail(email)) fields.email = 'Enter a valid email address.';
    if (!input.note.trim()) fields.note = 'Say how they paid, for example “Bank transfer, 3 Jan”.';
    if (Object.keys(fields).length) throw new AppError('validation', 'Check the highlighted fields.', fields);
    const student = await aupdate('people', (l) => {
      const found = l.find((p) => p.email === email);
      if (found && found.role !== 'student') throw new AppError('conflict', 'That email belongs to a staff account.', { email: 'That email belongs to a staff account.' });
      if (found) return { next: l, result: found };
      const p: Person = { id: newId(), email, name: input.name.trim(), role: 'student', headline: '', bio: '', photoMediaId: null, phone: '', goals: [], preferences: structuredClone(DEFAULT_PREFS), onboardedAt: null, createdAt: nowIso(), disabled: false, salt: '', hash: '' };
      return { next: [...l, p], result: p };
    });
    await aupdate('enrolments', (l) => {
      const i = l.findIndex((e) => e.studentId === student.id && e.cohortId === input.cohortId);
      const rec: Enrolment = { id: i >= 0 ? l[i].id : newId(), cohortId: input.cohortId, studentId: student.id, status: 'active', source: 'manual', paymentId: null, note: input.note.trim(), enrolledBy: me.id, createdAt: i >= 0 ? l[i].createdAt : nowIso(), revokedAt: null };
      if (i >= 0) l[i] = rec; else l.push(rec);
      return { next: l, result: undefined };
    });
    await audit(me.id, 'enrolled manually', `${student.email} (${input.note.trim()})`);
    await notifyPeople([student.id], 'enrolment', 'You’re enrolled', 'Esther added you to the cohort.', '/learn');
  },
  async setAccess(enrolmentId: ID, active: boolean, reason: string): Promise<void> {
    const me = await requirePerm('enrol');
    if (!active && !reason.trim()) throw new AppError('validation', 'Give a short reason. It stays in the record.');
    await aupdate('enrolments', (l) => ({ next: l.map((e) => (e.id === enrolmentId ? { ...e, status: active ? 'active' : 'revoked', revokedAt: active ? null : nowIso(), note: reason.trim() ? `${e.note ? e.note + ' · ' : ''}${active ? 'Restored' : 'Removed'}: ${reason.trim()}` : e.note } : e)), result: undefined }));
    await audit(me.id, active ? 'restored access' : 'removed access', `${enrolmentId}: ${reason}`);
  },

  // ---- assignments and review
  async assignments(cohortId: ID) {
    await requirePerm('desk');
    const [list, subs, weeks, enrols, groups] = await Promise.all([aread('assignments'), aread('submissions'), aread('weeks'), aread('enrolments'), aread('groups')]);
    const students = enrols.filter((e) => e.cohortId === cohortId && e.status === 'active').length;
    return list.filter((a) => a.cohortId === cohortId).sort((a, b) => a.dueAt.localeCompare(b.dueAt)).map((a) => {
      const latest = new Map<string, Submission>();
      subs.filter((s) => s.assignmentId === a.id).forEach((s) => { const k = s.groupId ?? s.studentId; const p = latest.get(k); if (!p || s.version > p.version) latest.set(k, s); });
      const ls = [...latest.values()];
      const covered = new Set(ls.flatMap((s) => (s.groupId ? groups.find((g) => g.id === s.groupId)?.memberIds ?? [] : [s.studentId])));
      return { assignment: a, week: weeks.find((w) => w.id === a.weekId) ?? null, handedIn: covered.size, toReview: ls.filter((s) => s.status === 'submitted').length, complete: ls.filter((s) => s.status === 'complete').length, students };
    });
  },
  async saveAssignment(input: Partial<Assignment> & { cohortId: ID; title: string; dueAt: string }): Promise<Assignment> {
    const me = await requirePerm('lessons');
    const fields: Record<string, string> = {};
    if (input.title.trim().length < 3) fields.title = 'Give the assignment a title.';
    if (!input.dueAt || Number.isNaN(new Date(input.dueAt).getTime())) fields.dueAt = 'Choose a due date.';
    if (input.acceptFile === false && input.acceptLink === false && input.acceptText === false) fields.accept = 'Allow at least one way to hand in.';
    if (Object.keys(fields).length) throw new AppError('validation', 'Check the highlighted fields.', fields);
    const saved = await aupdate('assignments', (l) => {
      if (input.id) { const i = l.findIndex((a) => a.id === input.id); l[i] = { ...l[i], ...input, title: input.title.trim() }; return { next: l, result: l[i] }; }
      const a: Assignment = { id: newId(), cohortId: input.cohortId, weekId: input.weekId ?? null, title: input.title.trim(), instructionsHtml: input.instructionsHtml ?? '', dueAt: input.dueAt, acceptFile: input.acceptFile ?? true, acceptLink: input.acceptLink ?? true, acceptText: input.acceptText ?? true, shareWithClass: input.shareWithClass ?? false, allowResubmit: input.allowResubmit ?? true, requiredForCertificate: input.requiredForCertificate ?? true, groupWork: input.groupWork ?? false, createdAt: nowIso() };
      return { next: [...l, a], result: a };
    });
    await audit(me.id, input.id ? 'updated assignment' : 'created assignment', saved.title);
    return saved;
  },
  async deleteAssignment(id: ID): Promise<void> {
    const me = await requirePerm('lessons');
    if ((await aread('submissions')).some((s) => s.assignmentId === id)) throw new AppError('conflict', 'Students have handed this in, so it can’t be deleted. Edit it instead.');
    await aupdate('assignments', (l) => ({ next: l.filter((a) => a.id !== id), result: undefined }));
    await audit(me.id, 'deleted assignment', id);
  },
  async review(assignmentId: ID) {
    await requirePerm('desk');
    const a = (await aread('assignments')).find((x) => x.id === assignmentId);
    if (!a) throw new AppError('not_found', 'That assignment doesn’t exist.');
    const [subs, people, enrols, groups] = await Promise.all([aread('submissions'), aread('people'), aread('enrolments'), aread('groups')]);
    const students = enrols.filter((e) => e.cohortId === a.cohortId && e.status === 'active').map((e) => people.find((p) => p.id === e.studentId)!).filter(Boolean);
    const myGroups = groups.filter((g) => g.assignmentId === a.id);
    return {
      assignment: a,
      groups: myGroups.map((g) => ({ ...g, channel: groupChannel(a.cohortId, g.id) })),
      rows: students.map((p) => {
        const mine = submissionsFor(p.id, subs, groups).filter((s) => s.assignmentId === a.id).sort((x, y) => y.version - x.version);
        const g = myGroups.find((x) => x.memberIds.includes(p.id));
        return { student: toPublic(p), latest: mine[0] ?? null, versions: mine.length, group: g ? { id: g.id, name: g.name } : null, handedInBy: mine[0] ? people.find((x) => x.id === mine[0].studentId)?.name ?? null : null };
      }).sort((x, y) => (x.latest?.status === 'submitted' ? 0 : 1) - (y.latest?.status === 'submitted' ? 0 : 1) || (x.latest?.submittedAt ?? 'z').localeCompare(y.latest?.submittedAt ?? 'z')),
    };
  },
  // ---- group work
  /** Replaces the groups for one group assignment. Each group gets its own chat. */
  async saveGroups(assignmentId: ID, input: { id?: ID; name: string; memberIds: ID[] }[]): Promise<void> {
    const me = await requirePerm('lessons');
    const a = (await aread('assignments')).find((x) => x.id === assignmentId);
    if (!a) throw new AppError('not_found', 'That assignment doesn’t exist.');
    const seen = new Set<ID>();
    for (const g of input) {
      if (!g.name.trim()) throw new AppError('validation', 'Every group needs a name.');
      for (const m of g.memberIds) { if (seen.has(m)) throw new AppError('validation', 'A student can only be in one group for this assignment.'); seen.add(m); }
    }
    const people = await aread('people');
    const created: Group[] = [];
    await aupdate('groups', (l) => {
      const others = l.filter((g) => g.assignmentId !== assignmentId);
      const mine = input.filter((g) => g.memberIds.length).map((g) => {
        const old = l.find((x) => x.id === g.id && x.assignmentId === assignmentId);
        const rec: Group = { id: old?.id ?? newId(), cohortId: a.cohortId, assignmentId, name: g.name.trim().slice(0, 60), memberIds: [...g.memberIds], createdAt: old?.createdAt ?? nowIso() };
        if (!old) created.push(rec);
        return rec;
      });
      return { next: [...others, ...mine], result: undefined };
    });
    // Open each new group's chat with a short welcome so it isn't empty.
    if (created.length) {
      await aupdate('chat', (l) => ({ next: [...l, ...created.map((g) => ({ id: newId(), channel: groupChannel(a.cohortId, g.id), authorId: me.id, body: `Welcome, ${g.memberIds.map((id) => people.find((p) => p.id === id)?.name.split(' ')[0] ?? 'friend').join(', ')}! This is your group chat for “${a.title}”. Use it to plan and share ideas. One of you hands in for the whole group.`, createdAt: nowIso(), hidden: false }))], result: undefined }));
      for (const g of created) await notifyPeople(g.memberIds, 'message', `You’re in ${g.name}`, `Group work: “${a.title}”. Your group chat is open.`, `/learn/messages?c=${encodeURIComponent(groupChannel(a.cohortId, g.id))}`);
    }
    await audit(me.id, 'arranged groups for', a.title);
  },
  /** Splits the cohort's active students into random groups of about `size`. */
  async autoGroups(assignmentId: ID, size: number): Promise<void> {
    await requirePerm('lessons');
    const a = (await aread('assignments')).find((x) => x.id === assignmentId);
    if (!a) throw new AppError('not_found', 'That assignment doesn’t exist.');
    const ids = (await aread('enrolments')).filter((e) => e.cohortId === a.cohortId && e.status === 'active').map((e) => e.studentId);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    const n = Math.max(1, Math.round(ids.length / Math.max(2, size)));
    const groups = Array.from({ length: n }, (_, i) => ({ name: `Group ${String.fromCharCode(65 + i)}`, memberIds: [] as ID[] }));
    ids.forEach((id, i) => groups[i % n].memberIds.push(id));
    await desk.saveGroups(assignmentId, groups);
  },

  // ---- reminders
  /** Sends a private message (and a notification) to each student who hasn't handed in. */
  async remind(assignmentId: ID, studentIds: ID[], template: string): Promise<number> {
    const me = await requirePerm('message');
    const a = (await aread('assignments')).find((x) => x.id === assignmentId);
    if (!a) throw new AppError('not_found', 'That assignment doesn’t exist.');
    if (!template.trim()) throw new AppError('validation', 'Write the reminder first.');
    const people = await aread('people');
    const msgs = studentIds.map((sid) => {
      const p = people.find((x) => x.id === sid);
      const body = template.replaceAll('{name}', p?.name.split(' ')[0] ?? 'there').replaceAll('{assignment}', a.title).replaceAll('{due}', formatWhen(a.dueAt)).trim();
      return { id: newId(), channel: dmChannel(a.cohortId, sid), authorId: me.id, body: body.slice(0, 4000), createdAt: nowIso(), hidden: false };
    });
    await aupdate('chat', (l) => ({ next: [...l, ...msgs], result: undefined }));
    for (const sid of studentIds) await notifyPeople([sid], 'deadline', `Reminder: “${a.title}”`, `A message from ${me.name.replace(/\s*\(.*\)/, '')}`, '/learn/messages?c=dm');
    await audit(me.id, `sent ${studentIds.length} reminder${studentIds.length === 1 ? '' : 's'} for`, a.title);
    return studentIds.length;
  },

  async giveFeedback(submissionId: ID, input: { html: string; status: 'complete' | 'needs_revision' | 'submitted'; staffNote?: string }): Promise<void> {
    const me = await requirePerm('review');
    const s = await aupdate('submissions', (l) => {
      const i = l.findIndex((x) => x.id === submissionId);
      if (i < 0) throw new AppError('not_found', 'That submission doesn’t exist.');
      l[i] = { ...l[i], status: input.status, feedback: input.html.trim() ? { html: input.html, by: me.id, at: nowIso() } : l[i].feedback, staffNote: input.staffNote ?? l[i].staffNote };
      return { next: l, result: l[i] };
    });
    const a = (await aread('assignments')).find((x) => x.id === s.assignmentId)!;
    const fbGroup = s.groupId ? (await aread('groups')).find((g) => g.id === s.groupId) : null;
    if (input.html.trim()) await notifyPeople(fbGroup ? fbGroup.memberIds : [s.studentId], 'feedback', `Feedback on “${a.title}”`, input.status === 'needs_revision' ? 'A small revision was requested.' : input.status === 'complete' ? 'Marked complete.' : 'New feedback.', `/learn/assignments/${a.id}`);
    await audit(me.id, `reviewed (${input.status})`, a.title);
  },

  // ---- announcements, prompts
  async announcements(cohortId: ID) {
    await requirePerm('desk');
    return (await aread('announcements')).filter((a) => a.cohortId === cohortId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async saveAnnouncement(input: { id?: ID; cohortId: ID; title: string; body: string; pinned: boolean }): Promise<void> {
    const me = await requirePerm('announce');
    const fields: Record<string, string> = {};
    if (input.title.trim().length < 3) fields.title = 'Add a short title.';
    if (input.body.trim().length < 3) fields.body = 'Write the announcement.';
    if (Object.keys(fields).length) throw new AppError('validation', 'Check the highlighted fields.', fields);
    await aupdate('announcements', (l) => {
      if (input.id) return { next: l.map((a) => (a.id === input.id ? { ...a, title: input.title.trim(), body: input.body.trim(), pinned: input.pinned } : a)), result: undefined };
      return { next: [{ id: newId(), cohortId: input.cohortId, title: input.title.trim(), body: input.body.trim(), pinned: input.pinned, authorId: me.id, createdAt: nowIso() }, ...l], result: undefined };
    });
    if (!input.id) {
      const ids = (await aread('enrolments')).filter((e) => e.cohortId === input.cohortId && e.status === 'active').map((e) => e.studentId);
      await notifyPeople(ids, 'announcement', input.title.trim(), input.body.trim().slice(0, 100), '/learn/announcements');
    }
    await audit(me.id, input.id ? 'edited announcement' : 'posted announcement', input.title);
  },
  async deleteAnnouncement(id: ID): Promise<void> {
    const me = await requirePerm('announce');
    await aupdate('announcements', (l) => ({ next: l.filter((a) => a.id !== id), result: undefined }));
    await audit(me.id, 'deleted announcement', id);
  },
  async prompts(cohortId: ID) {
    await requirePerm('desk');
    return (await aread('prompts')).filter((p) => p.cohortId === cohortId).sort((a, b) => a.weekIndex - b.weekIndex);
  },
  async savePrompt(input: { id?: ID; cohortId: ID; weekIndex: number; text: string }): Promise<void> {
    await requirePerm('announce');
    if (input.text.trim().length < 5) throw new AppError('validation', 'Write the prompt.', { text: 'Write the prompt.' });
    await aupdate('prompts', (l) => {
      if (input.id) return { next: l.map((p) => (p.id === input.id ? { ...p, text: input.text.trim(), weekIndex: input.weekIndex } : p)), result: undefined };
      return { next: [...l, { id: newId(), cohortId: input.cohortId, weekIndex: input.weekIndex, text: input.text.trim(), createdAt: nowIso() }], result: undefined };
    });
  },
  async deletePrompt(id: ID): Promise<void> {
    await requirePerm('announce');
    await aupdate('prompts', (l) => ({ next: l.filter((p) => p.id !== id), result: undefined }));
  },

  // ---- community moderation
  async moderation(cohortId: ID) {
    await requirePerm('moderate');
    const [threads, replies, people] = await Promise.all([aread('threads'), aread('replies'), aread('people')]);
    const name = (id: ID) => people.find((p) => p.id === id)?.name ?? 'Former member';
    return threads.filter((t) => t.cohortId === cohortId).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.lastActivityAt.localeCompare(a.lastActivityAt)).map((t) => ({
      thread: t, author: name(t.authorId), replies: replies.filter((r) => r.threadId === t.id).length,
      answered: replies.some((r) => r.threadId === t.id && isStaff(people.find((p) => p.id === r.authorId)?.role)),
    }));
  },
  async setThread(threadId: ID, patch: Partial<Pick<Thread, 'pinned' | 'resolved' | 'hidden'>>): Promise<void> {
    const me = await requirePerm('moderate');
    await aupdate('threads', (l) => ({ next: l.map((t) => (t.id === threadId ? { ...t, ...patch } : t)), result: undefined }));
    await audit(me.id, `thread ${Object.entries(patch).map(([k, v]) => `${k}=${v}`).join(', ')}`, threadId);
  },
  async hideReply(replyId: ID): Promise<void> {
    const me = await requirePerm('moderate');
    await aupdate('replies', (l) => ({ next: l.map((r) => (r.id === replyId ? { ...r, hidden: true } : r)), result: undefined }));
    await audit(me.id, 'hid a reply', replyId);
  },

  // ---- messages
  async conversations(cohortId: ID) {
    const me = await requirePerm('message');
    const [msgs, people, reads, enrols] = await Promise.all([aread('chat'), aread('people'), aread('chatReads'), aread('enrolments')]);
    const studentIds = enrols.filter((e) => e.cohortId === cohortId).map((e) => e.studentId);
    const last = (ch: string) => msgs.filter((m) => m.channel === ch && !m.hidden).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
    const unread = (ch: string) => { const r = reads.find((x) => x.personId === me.id && x.channel === ch)?.lastReadAt ?? ''; return msgs.filter((m) => m.channel === ch && !m.hidden && m.authorId !== me.id && m.createdAt > r).length; };
    const cls = classChannel(cohortId);
    const [groups, assignments] = await Promise.all([aread('groups'), aread('assignments')]);
    const groupChats = groups.filter((g) => g.cohortId === cohortId).map((g) => { const ch = groupChannel(cohortId, g.id); return { id: ch, label: `${g.name} · ${assignments.find((a) => a.id === g.assignmentId)?.title ?? 'Group work'}`, kind: 'group' as const, last: last(ch), unread: unread(ch) }; });
    const dms = studentIds.map((sid) => ({ id: dmChannel(cohortId, sid), label: people.find((p) => p.id === sid)?.name ?? 'Student', kind: 'dm' as const, last: last(dmChannel(cohortId, sid)), unread: unread(dmChannel(cohortId, sid)) }))
      .sort((a, b) => (b.last?.createdAt ?? '').localeCompare(a.last?.createdAt ?? ''));
    return [{ id: cls, label: 'Class chat', kind: 'class' as const, last: last(cls), unread: unread(cls) }, ...groupChats, ...dms];
  },

  // ---- workbook
  async workbook(): Promise<Workbook> { await requirePerm('desk'); return (await aread('workbook'))!; },
  async saveWorkbook(book: Workbook): Promise<void> {
    const me = await requirePerm('lessons');
    if (!book.title.trim()) throw new AppError('validation', 'Give the workbook a title.');
    await aupdate('workbook', () => ({ next: { ...book, chapters: book.chapters.map((c, i) => ({ ...c, order: i + 1 })) }, result: undefined }));
    await audit(me.id, 'updated workbook', book.title);
  },

  // ---- certificates
  async certificates(cohortId: ID) {
    await requirePerm('desk');
    const [enrols, people, lessons, progress, assignments, subs, certs, groups] = await Promise.all([aread('enrolments'), aread('people'), aread('lessons'), aread('progress'), aread('assignments'), aread('submissions'), aread('certificates'), aread('groups')]);
    return enrols.filter((e) => e.cohortId === cohortId && e.status === 'active').map((e) => {
      const p = people.find((x) => x.id === e.studentId)!;
      const elig = certificateEligibility({ lessons: lessons.filter((l) => l.cohortId === cohortId), progress: progress.filter((x) => x.studentId === p.id), assignments: assignments.filter((a) => a.cohortId === cohortId), submissions: submissionsFor(p.id, subs, groups) });
      return { student: toPublic(p), eligibility: elig, certificate: certs.find((c) => c.studentId === p.id && c.cohortId === cohortId) ?? null };
    }).sort((a, b) => Number(b.eligibility.eligible) - Number(a.eligibility.eligible) || a.student.name.localeCompare(b.student.name));
  },
  async issueCertificate(cohortId: ID, studentId: ID, override = false): Promise<Certificate> {
    const me = await requirePerm('certificates');
    const rows = await desk.certificates(cohortId);
    const row = rows.find((r) => r.student.id === studentId);
    if (!row) throw new AppError('not_found', 'That student isn’t in this cohort.');
    if (!row.eligibility.eligible && !override) throw new AppError('validation', `Not eligible yet: ${row.eligibility.missing.join('; ')}.`);
    const code = `EA-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
    const cert = await aupdate('certificates', (l) => {
      const i = l.findIndex((c) => c.studentId === studentId && c.cohortId === cohortId);
      const rec: Certificate = { id: i >= 0 ? l[i].id : newId(), cohortId, studentId, code: i >= 0 ? l[i].code : code, issuedAt: nowIso(), issuedBy: me.id, revokedAt: null };
      if (i >= 0) l[i] = rec; else l.push(rec);
      return { next: l, result: rec };
    });
    await audit(me.id, override ? 'issued certificate (override)' : 'issued certificate', `${row.student.name} ${cert.code}`);
    await notifyPeople([studentId], 'enrolment', 'Your certificate is ready', 'Congratulations on completing the programme.', '/learn/certificate');
    return cert;
  },
  async revokeCertificate(certId: ID): Promise<void> {
    const me = await requirePerm('certificates');
    await aupdate('certificates', (l) => ({ next: l.map((c) => (c.id === certId ? { ...c, revokedAt: nowIso() } : c)), result: undefined }));
    await audit(me.id, 'revoked certificate', certId);
  },

  // ---- payments
  async payments() {
    await requirePerm('payments');
    const [list, people, cohorts] = await Promise.all([aread('payments'), aread('people'), aread('cohorts')]);
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((p) => ({ payment: p, student: people.find((x) => x.id === p.studentId)?.name ?? 'Student', email: people.find((x) => x.id === p.studentId)?.email ?? '', cohort: cohorts.find((c) => c.id === p.cohortId)?.name ?? '' }));
  },
  /** Reconcile a payment the provider confirmed but the site missed. Recorded with who did it. */
  async markPaymentReceived(paymentId: ID, note: string): Promise<void> {
    const me = await requirePerm('payments');
    if (!note.trim()) throw new AppError('validation', 'Add the provider reference or a short note.');
    const pay = await aupdate('payments', (l) => { const i = l.findIndex((p) => p.id === paymentId); l[i] = { ...l[i], status: 'success', verifiedAt: nowIso() }; return { next: l, result: l[i] }; });
    await activateFromPayment(pay);
    await audit(me.id, 'reconciled payment', `${pay.reference}: ${note}`);
  },

  // ---- team
  async team() {
    await requirePerm('desk');
    return (await aread('people')).filter((p) => isStaff(p.role)).map(toPublic);
  },
  async addStaff(input: { name: string; email: string; role: StaffRole; password: string }): Promise<void> {
    const me = await requirePerm('team');
    const email = input.email.trim().toLowerCase();
    const fields: Record<string, string> = {};
    if (input.name.trim().length < 2) fields.name = 'Enter their name.';
    if (!validEmail(email)) fields.email = 'Enter a valid email address.';
    if (input.role === 'owner') fields.role = 'There is only one owner.';
    const pw = passwordProblems(input.password); if (pw) fields.password = pw;
    if (Object.keys(fields).length) throw new AppError('validation', 'Check the highlighted fields.', fields);
    const creds = await hashPassword(input.password);
    await aupdate('people', (l) => {
      if (l.some((p) => p.email === email)) throw new AppError('conflict', 'Someone already uses that email.', { email: 'Someone already uses that email.' });
      return { next: [...l, { id: newId(), email, name: input.name.trim(), role: input.role, headline: '', bio: '', photoMediaId: null, phone: '', goals: [], preferences: structuredClone(DEFAULT_PREFS), onboardedAt: nowIso(), createdAt: nowIso(), disabled: false, ...creds }], result: undefined };
    });
    await audit(me.id, `added ${input.role}`, email);
  },
  async setStaff(personId: ID, patch: { role?: StaffRole; disabled?: boolean }): Promise<void> {
    const me = await requirePerm('team');
    if (personId === me.id) throw new AppError('forbidden', 'You can’t change your own access.');
    if (patch.role === 'owner') throw new AppError('forbidden', 'There is only one owner.');
    await aupdate('people', (l) => ({ next: l.map((p) => (p.id === personId && p.role !== 'owner' ? { ...p, ...patch } : p)), result: undefined }));
    await audit(me.id, 'changed staff access', `${personId} ${JSON.stringify(patch)}`);
  },

  // ---- public site
  async saveSite(patch: Partial<SiteContent>): Promise<void> {
    const me = await requirePerm('site');
    await aupdate('site', (s) => ({ next: { ...s!, ...patch }, result: undefined }));
    await audit(me.id, 'updated public pages', Object.keys(patch).join(', '));
  },
  async saveProgramme(patch: Partial<Programme>): Promise<void> {
    const me = await requirePerm('site');
    await aupdate('programmes', (l) => ({ next: l.map((p, i) => (i === 0 ? { ...p, ...patch } : p)), result: undefined }));
    await audit(me.id, 'updated programme', Object.keys(patch).join(', '));
  },
  async activity() {
    await requirePerm('desk');
    const [list, people] = await Promise.all([aread('audit'), aread('people')]);
    return list.slice(0, 50).map((a) => ({ ...a, actor: people.find((p) => p.id === a.actorId)?.name ?? 'Someone' }));
  },

  // ---- answer library and reply suggestions (staff only; students never see these)
  async answers(): Promise<(AnswerEntry & { topicLabel: string })[]> {
    await requirePerm('message');
    return (await aread('answers')).map((a) => ({ ...a, topicLabel: topicLabel(a.topic) })).sort((a, b) => b.askedCount - a.askedCount || b.uses - a.uses);
  },
  async saveAnswer(input: { id?: ID; question: string; answer: string }): Promise<AnswerEntry> {
    const me = await requirePerm('message');
    const question = input.question.trim(); const answer = input.answer.trim();
    const fields: Record<string, string> = {};
    if (question.length < 6) fields.question = 'Write the question the way a student might ask it.';
    if (answer.length < 6) fields.answer = 'Write the answer.';
    if (Object.keys(fields).length) throw new AppError('validation', 'Check the highlighted fields.', fields);
    return aupdate('answers', (l) => {
      const i = input.id ? l.findIndex((a) => a.id === input.id) : -1;
      const rec: AnswerEntry = i >= 0 ? { ...l[i], question, answer, topic: topicOf(question), updatedAt: nowIso() }
        : { id: newId(), question, answer, topic: topicOf(question), uses: 0, dismissals: 0, askedCount: 1, createdBy: me.id, createdAt: nowIso(), updatedAt: nowIso() };
      if (i >= 0) l[i] = rec; else l.push(rec);
      return { next: l, result: rec };
    });
  },
  async deleteAnswer(id: ID): Promise<void> {
    await requirePerm('message');
    await aupdate('answers', (l) => ({ next: l.filter((a) => a.id !== id), result: undefined }));
  },
  /** Copies the website FAQs into the library so suggestions work from day one. */
  async importFaqs(): Promise<number> {
    const me = await requirePerm('message');
    const site = await aread('site');
    const existing = await aread('answers');
    const fresh = (site?.faqs ?? []).filter((f) => f.q.trim() && f.a.trim() && !existing.some((e) => similarity(e.question, f.q) > 0.8));
    if (!fresh.length) return 0;
    await aupdate('answers', (l) => ({ next: [...l, ...fresh.map((f) => ({ id: newId(), question: f.q.trim(), answer: f.a.trim(), topic: topicOf(f.q), uses: 0, dismissals: 0, askedCount: 0, createdBy: me.id, createdAt: nowIso(), updatedAt: nowIso() }))], result: undefined }));
    return fresh.length;
  },
  /**
   * Finds the student's latest message still waiting for a staff reply in a chat,
   * and ranks library answers for it. Nothing is sent: staff choose.
   */
  async suggest(channel: string) {
    await requirePerm('message');
    const [msgs, people, answers] = await Promise.all([aread('chat'), aread('people'), aread('answers')]);
    const list = msgs.filter((m) => m.channel === channel && !m.hidden).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const lastStaff = [...list].reverse().find((m) => isStaff(people.find((p) => p.id === m.authorId)?.role));
    const waiting = list.filter((m) => (!lastStaff || m.createdAt > lastStaff.createdAt) && !isStaff(people.find((p) => p.id === m.authorId)?.role));
    const question = waiting.map((m) => m.body).join('\n').trim();
    // Rank everything that is waiting; the score threshold keeps "thank you" from matching anything.
    if (!question) return { question: null, matches: [] };
    const matches = rank(question, answers).map((m) => ({ id: m.entry.id, question: m.entry.question, answer: m.entry.answer, confidence: m.confidence, uses: m.entry.uses }));
    return { question, matches };
  },
  /** Feedback from staff that teaches the ranking. */
  async rateSuggestion(id: ID, outcome: 'used' | 'dismissed'): Promise<void> {
    await requirePerm('message');
    await aupdate('answers', (l) => ({ next: l.map((a) => (a.id === id ? { ...a, uses: a.uses + (outcome === 'used' ? 1 : 0), askedCount: a.askedCount + (outcome === 'used' ? 1 : 0), dismissals: a.dismissals + (outcome === 'dismissed' ? 1 : 0) } : a)), result: undefined }));
  },
  /** Saves a staff reply to a student question into the library (or counts it on a near-identical entry). */
  async learnAnswer(question: string, answer: string): Promise<'added' | 'counted' | 'skipped'> {
    const me = await requirePerm('message');
    if (!looksLikeQuestion(question) || answer.trim().length < 20) return 'skipped';
    const existing = await aread('answers');
    const twin = existing.find((e) => similarity(e.question, question) >= 0.75);
    if (twin) { await aupdate('answers', (l) => ({ next: l.map((a) => (a.id === twin.id ? { ...a, askedCount: a.askedCount + 1 } : a)), result: undefined })); return 'counted'; }
    await aupdate('answers', (l) => ({ next: [...l, { id: newId(), question: question.trim().slice(0, 600), answer: answer.trim().slice(0, 4000), topic: topicOf(question), uses: 0, dismissals: 0, askedCount: 1, createdBy: me.id, createdAt: nowIso(), updatedAt: nowIso() }], result: undefined }));
    return 'added';
  },

  // ---- live sessions
  async sessions(cohortId: ID): Promise<LiveSession[]> {
    await requirePerm('desk');
    return (await aread('sessions')).filter((x) => x.cohortId === cohortId).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  },
  async saveSession(input: { id?: ID; cohortId: ID; title: string; description: string; startsAt: string; durationMin: number; joinUrl: string; recordingUrl?: string | null }): Promise<LiveSession> {
    const me = await requirePerm('announce');
    const fields: Record<string, string> = {};
    if (input.title.trim().length < 3) fields.title = 'Give the session a title.';
    if (!input.startsAt || Number.isNaN(new Date(input.startsAt).getTime())) fields.startsAt = 'Choose a date and time.';
    if (!/^https:\/\/\S+$/i.test(input.joinUrl.trim())) fields.joinUrl = 'Paste the full meeting link, starting with https://';
    if (input.recordingUrl && !/^https:\/\/\S+$/i.test(input.recordingUrl.trim())) fields.recordingUrl = 'Paste the full recording link, starting with https://';
    if (Object.keys(fields).length) throw new AppError('validation', 'Check the highlighted fields.', fields);
    const isNew = !input.id;
    const saved = await aupdate('sessions', (l) => {
      const i = input.id ? l.findIndex((x) => x.id === input.id) : -1;
      const rec: LiveSession = { id: i >= 0 ? l[i].id : newId(), cohortId: input.cohortId, title: input.title.trim(), description: input.description.trim(), startsAt: new Date(input.startsAt).toISOString(), durationMin: Math.min(480, Math.max(15, Math.round(input.durationMin) || 60)), joinUrl: input.joinUrl.trim(), recordingUrl: input.recordingUrl?.trim() || null, createdBy: i >= 0 ? l[i].createdBy : me.id, createdAt: i >= 0 ? l[i].createdAt : nowIso() };
      if (i >= 0) l[i] = rec; else l.push(rec);
      return { next: l, result: rec };
    });
    const students = (await aread('enrolments')).filter((e) => e.cohortId === input.cohortId && e.status === 'active').map((e) => e.studentId);
    if (isNew) await notifyPeople(students, 'announcement', `Live session: ${saved.title}`, formatWhen(saved.startsAt), '/learn/live');
    else if (input.recordingUrl) await notifyPeople(students, 'announcement', `Recording ready: ${saved.title}`, 'Watch it any time.', '/learn/live');
    await audit(me.id, isNew ? 'scheduled live session' : 'updated live session', saved.title);
    return saved;
  },
  async deleteSession(id: ID): Promise<void> {
    const me = await requirePerm('announce');
    await aupdate('sessions', (l) => ({ next: l.filter((x) => x.id !== id), result: undefined }));
    await audit(me.id, 'cancelled live session', id);
  },

  // ---- cohort report: what worked, what didn't, what students struggled with
  async report(cohortId: ID) {
    await requirePerm('desk');
    const [cohorts, enrols, people, weeks, lessons, progress, assignments, subs, groups, msgs, threads, replies, answers, sessions, notes] = await Promise.all([
      aread('cohorts'), aread('enrolments'), aread('people'), aread('weeks'), aread('lessons'), aread('progress'), aread('assignments'), aread('submissions'),
      aread('groups'), aread('chat'), aread('threads'), aread('replies'), aread('answers'), aread('sessions'), aread('notes'),
    ]);
    const cohort = cohorts.find((c) => c.id === cohortId);
    if (!cohort) throw new AppError('not_found', 'That cohort doesn’t exist.');
    const studentIds = enrols.filter((e) => e.cohortId === cohortId && e.status === 'active').map((e) => e.studentId);
    const students = studentIds.map((id) => people.find((p) => p.id === id)).filter((p): p is Person => !!p);
    const n = students.length;
    const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
    const staffIds = new Set(people.filter((p) => isStaff(p.role)).map((p) => p.id));

    // Lessons, week by week: where do people drop off?
    const cohortWeeks = weeks.filter((w) => w.cohortId === cohortId && !w.hidden).sort((a, b) => a.index - b.index);
    const now = new Date();
    const weekly = cohortWeeks.filter((w) => weekReleaseAt(cohort, w) <= now).map((w) => {
      const ls = lessons.filter((l) => l.weekId === w.id && l.status === 'published' && !l.hidden);
      const finished = students.filter((p) => ls.length && ls.every((l) => isLessonComplete(progress.find((x) => x.studentId === p.id && x.lessonId === l.id), l))).length;
      return { index: w.index, title: w.title, lessons: ls.length, finishedPct: pct(finished, n), current: w.index === currentWeekIndex(cohort) };
    });
    // The current week is still in progress, so it can't count as a drop.
    const dropOff = weekly.find((w, i) => i > 0 && !w.current && weekly[i - 1].finishedPct - w.finishedPct >= 20) ?? null;

    // Lessons that held attention or lost it.
    const cohortLessons = lessons.filter((l) => l.cohortId === cohortId && l.status === 'published' && !l.hidden);
    const lessonStats = cohortLessons.map((l) => {
      const opened = progress.filter((x) => x.lessonId === l.id && studentIds.includes(x.studentId));
      const done = opened.filter((x) => isLessonComplete(x, l)).length;
      const marks = notes.filter((x) => x.lessonId === l.id && studentIds.includes(x.studentId)).reduce((a, x) => a + x.bookmarks.length + (x.text.trim() ? 1 : 0), 0);
      return { id: l.id, title: l.title, opened: opened.length, completedPct: pct(done, opened.length || 0), engagement: marks };
    }).filter((x) => x.opened > 0);
    const leastFinished = [...lessonStats].filter((x) => x.completedPct < 80).sort((a, b) => a.completedPct - b.completedPct).slice(0, 3);
    const mostEngaging = [...lessonStats].sort((a, b) => b.engagement - a.engagement).filter((x) => x.engagement > 0).slice(0, 3);

    // Assignments: on time, late, missing.
    const asg = assignments.filter((a) => a.cohortId === cohortId).sort((a, b) => a.dueAt.localeCompare(b.dueAt)).map((a) => {
      let onTime = 0; let late = 0; let missing = 0;
      for (const p of students) {
        const first = submissionsFor(p.id, subs, groups).filter((s) => s.assignmentId === a.id).sort((x, y) => x.submittedAt.localeCompare(y.submittedAt))[0];
        if (!first) { if (new Date(a.dueAt) < now) missing++; } else if (first.submittedAt <= a.dueAt) onTime++; else late++;
      }
      return { title: a.title, due: a.dueAt, notDueYet: new Date(a.dueAt) > now && onTime + late === 0, onTimePct: pct(onTime, n), latePct: pct(late, n), missingPct: pct(missing, n), groupWork: !!a.groupWork };
    });

    // Questions: what students asked about, and how fast they heard back.
    const cohortChannel = (ch: string) => ch.split(':')[1] === cohortId;
    const studentMsgs = msgs.filter((m) => cohortChannel(m.channel) && !m.hidden && studentIds.includes(m.authorId));
    const asked = [
      // Questions, and complaints that clearly belong to a topic ("keeps buffering, too much data").
      ...studentMsgs.filter((m) => looksLikeQuestion(m.body) || topicOf(m.body) !== OTHER_TOPIC.key).map((m) => ({ by: m.authorId, text: m.body, at: m.createdAt })),
      ...threads.filter((t) => t.cohortId === cohortId && studentIds.includes(t.authorId)).map((t) => ({ by: t.authorId, text: `${t.title}. ${t.body}`, at: t.createdAt })),
    ];
    // A topic is only a proven pattern when several different students raised it.
    const recurringAt = Math.max(3, Math.ceil(n * 0.2));
    const byTopic = new Map<string, { people: Set<string>; count: number; examples: string[] }>();
    for (const q of asked) {
      const t = topicOf(q.text);
      const e = byTopic.get(t) ?? { people: new Set(), count: 0, examples: [] };
      e.people.add(q.by); e.count++; if (e.examples.length < 3) e.examples.push(q.text.slice(0, 140));
      byTopic.set(t, e);
    }
    const topics = [...byTopic.entries()].map(([key, v]) => ({
      key, label: key === OTHER_TOPIC.key ? OTHER_TOPIC.label : topicLabel(key), students: v.people.size, questions: v.count, examples: v.examples,
      status: v.people.size >= recurringAt ? 'recurring' as const : v.people.size >= 2 ? 'watch' as const : 'one-off' as const,
    })).sort((a, b) => b.students - a.students || b.questions - a.questions);

    // Response time in private messages and group chats.
    const waits: number[] = []; let unanswered = 0;
    for (const ch of new Set(msgs.filter((m) => cohortChannel(m.channel) && !m.channel.startsWith('class')).map((m) => m.channel))) {
      const list = msgs.filter((m) => m.channel === ch && !m.hidden).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      let waitingSince: string | null = null;
      for (const m of list) {
        if (staffIds.has(m.authorId)) { if (waitingSince) { waits.push((new Date(m.createdAt).getTime() - new Date(waitingSince).getTime()) / 3_600_000); waitingSince = null; } }
        else if (!waitingSince) waitingSince = m.createdAt;
      }
      if (waitingSince) unanswered++;
    }
    waits.sort((a, b) => a - b);
    const medianHours = waits.length ? Math.round(waits[Math.floor(waits.length / 2)] * 10) / 10 : null;
    const cohortThreads = threads.filter((t) => t.cohortId === cohortId && !t.hidden);
    const threadsWithStaff = cohortThreads.filter((t) => replies.some((r) => r.threadId === t.id && staffIds.has(r.authorId))).length;

    // Access: how students take the course in.
    const access = {
      dataSaverPct: pct(students.filter((p) => p.preferences.dataSaver).length, n),
      reducedMotionPct: pct(students.filter((p) => p.preferences.reducedMotion).length, n),
      onboardedPct: pct(students.filter((p) => p.onboardedAt).length, n),
      inactive7dPct: pct(students.filter((p) => { const last = progress.filter((x) => x.studentId === p.id).map((x) => x.lastOpenedAt).sort().reverse()[0]; return !last || now.getTime() - new Date(last).getTime() > 7 * 86_400_000; }).length, n),
    };

    const cohortSessions = sessions.filter((x) => x.cohortId === cohortId);
    return {
      cohort, students: n, generatedAt: nowIso(), recurringAt,
      weekly, dropOff, leastFinished, mostEngaging, assignments: asg,
      questions: { total: asked.length, topics, medianHours, within24hPct: pct(waits.filter((h) => h <= 24).length, waits.length), unanswered, threads: cohortThreads.length, threadsAnsweredPct: pct(threadsWithStaff, cohortThreads.length) },
      library: { entries: answers.length, used: answers.reduce((a, x) => a + x.uses, 0), dismissed: answers.reduce((a, x) => a + x.dismissals, 0), retired: answers.filter((x) => x.dismissals >= 3 && x.dismissals > x.uses * 2).length },
      access,
      live: { held: cohortSessions.filter((x) => new Date(x.startsAt) < now).length, upcoming: cohortSessions.filter((x) => new Date(x.startsAt) >= now).length, withRecording: cohortSessions.filter((x) => x.recordingUrl).length },
    };
  },
};
