// Pure academy rules: release dates, access, expiry and certificate checks.
// No storage or React here, so the same rules can be unit tested and later
// mirrored in the database security policies.
import type { Cohort, Enrolment, Lesson, Week, Assignment, Submission, Progress } from './types';

/** Lagos is UTC+1 all year (no daylight saving). */
const LAGOS_OFFSET_HOURS = 1;
export const ACADEMY_TZ = 'Africa/Lagos';
const DAY = 86_400_000;

/** The instant a Lagos calendar date reaches the given hour. */
export function lagosInstant(date: string, hour = 0, minute = 0): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, hour - LAGOS_OFFSET_HOURS, minute));
}

/** Today's date in Lagos as YYYY-MM-DD. */
export function lagosDate(now: Date = new Date()): string {
  return new Date(now.getTime() + LAGOS_OFFSET_HOURS * 3_600_000).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function cohortOpensAt(c: Pick<Cohort, 'startDate'>): Date { return lagosInstant(c.startDate, 0); }
/** Access ends at the very end of the cohort's last day, Lagos time. */
export function cohortClosesAt(c: Pick<Cohort, 'endDate'>): Date { return new Date(lagosInstant(c.endDate, 0).getTime() + DAY - 1000); }

export function weekReleaseAt(c: Pick<Cohort, 'startDate' | 'releaseHour'>, w: Pick<Week, 'index' | 'releaseOverride'>): Date {
  if (w.releaseOverride) return new Date(w.releaseOverride);
  return new Date(lagosInstant(c.startDate, c.releaseHour).getTime() + (w.index - 1) * 7 * DAY);
}

export function cohortPhase(c: Cohort, now = new Date()): 'upcoming' | 'running' | 'ended' {
  if (now < cohortOpensAt(c)) return 'upcoming';
  if (now > cohortClosesAt(c)) return 'ended';
  return 'running';
}

/** Which week of the cohort it is today (0 before it starts). */
export function currentWeekIndex(c: Cohort, now = new Date()): number {
  const diff = now.getTime() - lagosInstant(c.startDate, c.releaseHour).getTime();
  if (diff < 0) return 0;
  return Math.floor(diff / (7 * DAY)) + 1;
}

export type AccessState = 'none' | 'pending' | 'revoked' | 'upcoming' | 'active' | 'expired';
export function accessState(e: Enrolment | null | undefined, c: Cohort | null | undefined, now = new Date()): AccessState {
  if (!e || !c) return 'none';
  if (e.status === 'revoked') return 'revoked';
  if (e.status === 'pending_payment') return 'pending';
  const phase = cohortPhase(c, now);
  return phase === 'upcoming' ? 'upcoming' : phase === 'ended' ? 'expired' : 'active';
}

export type LockReason = 'none' | 'pending' | 'revoked' | 'upcoming' | 'expired' | 'not_released' | 'hidden';
export interface LessonAccess { open: boolean; reason: LockReason; availableAt: Date | null }

/**
 * Whether a student may open a lesson right now. Staff always may (they use
 * preview). Hidden or draft content is treated as not existing for students.
 */
export function lessonAccess(args: {
  enrolment: Enrolment | null | undefined; cohort: Cohort; week: Week; lesson: Lesson; now?: Date; staff?: boolean;
}): LessonAccess {
  const { enrolment, cohort, week, lesson, staff } = args;
  const now = args.now ?? new Date();
  const releaseAt = weekReleaseAt(cohort, week);
  if (staff) return { open: true, reason: 'none', availableAt: releaseAt };
  if (week.hidden || lesson.hidden || lesson.status !== 'published') return { open: false, reason: 'hidden', availableAt: null };
  const state = accessState(enrolment, cohort, now);
  if (state !== 'active') return { open: false, reason: state === 'upcoming' ? 'upcoming' : (state as LockReason), availableAt: state === 'upcoming' ? releaseAt : null };
  if (now < releaseAt) return { open: false, reason: 'not_released', availableAt: releaseAt };
  return { open: true, reason: 'none', availableAt: releaseAt };
}

export const LOCK_MESSAGES: Record<LockReason, string> = {
  none: '',
  pending: 'Your enrolment is waiting for payment to be confirmed.',
  revoked: 'Your access to this cohort has been removed. Contact the academy if you think this is a mistake.',
  upcoming: 'The cohort hasn’t started yet.',
  expired: 'This cohort has ended, so its lessons are closed.',
  not_released: 'This week opens soon.',
  hidden: 'This lesson isn’t available.',
};

/** A lesson counts as complete when the student marks it, or watches most of it. */
export function isLessonComplete(p: Progress | undefined, lesson: Pick<Lesson, 'durationSec'>): boolean {
  if (!p) return false;
  if (p.completedAt) return true;
  return lesson.durationSec > 0 && p.watchedSec >= lesson.durationSec * 0.9;
}

export interface Eligibility { eligible: boolean; missing: string[] }
/**
 * Certificate check. The rules are Esther's to confirm; until then this asks
 * for every required assignment to be marked complete and every published
 * lesson to be finished. Issuing is always a manual step by staff.
 */
export function certificateEligibility(args: {
  lessons: Lesson[]; progress: Progress[]; assignments: Assignment[]; submissions: Submission[];
}): Eligibility {
  const missing: string[] = [];
  const published = args.lessons.filter((l) => l.status === 'published' && !l.hidden);
  const done = published.filter((l) => isLessonComplete(args.progress.find((p) => p.lessonId === l.id), l)).length;
  if (done < published.length) missing.push(`${published.length - done} lesson${published.length - done === 1 ? '' : 's'} still to finish`);
  for (const a of args.assignments.filter((x) => x.requiredForCertificate)) {
    const latest = latestSubmission(args.submissions.filter((s) => s.assignmentId === a.id));
    if (!latest || latest.status !== 'complete') missing.push(`“${a.title}” not yet marked complete`);
  }
  return { eligible: missing.length === 0, missing };
}

export function latestSubmission(list: Submission[]): Submission | undefined {
  return [...list].sort((a, b) => b.version - a.version)[0];
}

export function assignmentState(a: Assignment, latest: Submission | undefined, now = new Date()): 'todo' | 'overdue' | 'submitted' | 'needs_revision' | 'complete' {
  if (!latest) return now > new Date(a.dueAt) ? 'overdue' : 'todo';
  return latest.status === 'submitted' ? 'submitted' : latest.status;
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(opts: Intl.DateTimeFormatOptions, tz?: string): Intl.DateTimeFormat {
  const key = JSON.stringify([opts, tz]);
  if (!fmtCache.has(key)) fmtCache.set(key, new Intl.DateTimeFormat('en-GB', { ...opts, timeZone: tz }));
  return fmtCache.get(key)!;
}
/** Dates are shown in the viewer's own time zone; the academy time is added when it differs. */
export function formatWhen(d: Date | string, withTime = true): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  const local = fmt(withTime ? { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true } : { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(date);
  return local;
}
export function formatDay(date: string): string {
  return fmt({ day: 'numeric', month: 'long', year: 'numeric' }, 'UTC').format(new Date(date + 'T12:00:00Z'));
}
export function relative(d: Date | string, now = new Date()): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  const s = Math.round((date.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(s);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (abs < 60) return 'just now';
  if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(s / 86400), 'day');
  return formatWhen(date, false);
}
export function money(amount: number, currency: 'NGN' | 'USD'): string {
  return new Intl.NumberFormat(currency === 'NGN' ? 'en-NG' : 'en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
}
export function duration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}
export function minutesLabel(sec: number): string {
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)} hr ${m % 60 ? `${m % 60} min` : ''}`.trim() : `${m} min`;
}
export function wordCount(text: string): number { return (text.trim().match(/\S+/g) ?? []).length; }
export function dmChannel(cohortId: string, studentId: string) { return `dm:${cohortId}:${studentId}`; }
export function classChannel(cohortId: string) { return `class:${cohortId}`; }
export function groupChannel(cohortId: string, groupId: string) { return `group:${cohortId}:${groupId}`; }

/**
 * The submissions that count for one student: their own, plus any handed in by a
 * group they belong to. Every "has this person handed in?" check goes through here.
 */
export function submissionsFor<S extends { studentId: string; groupId?: string | null }>(studentId: string, subs: S[], groups: { id: string; memberIds: string[] }[]): S[] {
  const mine = new Set(groups.filter((g) => g.memberIds.includes(studentId)).map((g) => g.id));
  return subs.filter((s) => (s.groupId ? mine.has(s.groupId) : s.studentId === studentId));
}
