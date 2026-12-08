import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ClipboardCheck, MessagesSquare, MessageCircle, AlertTriangle, Users, CreditCard, Plus, ArrowUp, ArrowDown, Eye, EyeOff, Pencil, Trash2,
  ChevronDown, Video, Headphones, FileText, Upload, ArrowLeft, Save, PlayCircle, X, CheckCircle2, CalendarRange,
} from 'lucide-react';
import { desk, media } from '@/features/academy/api';
import { useAcademy, useAcademySession, Async, PageTitle, Card, Empty, Pill, Field, Spinner, SectionHeading, ProgressBar } from '@/features/academy/ui';
import { formatDay, formatWhen, money, relative, minutesLabel } from '@/features/academy/rules';
import { RichText } from '@/features/academy/RichText';
import { AppError, userMessage } from '@/lib/data/errors';
import { formatBytes } from '@/lib/utils/format';
import { useToast } from '@/components/ui/Toast';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { PageTour } from '@/features/onboarding/PageTour';
import { Toggle } from '../learn/LearnPages';
import { useDeskCohort } from './DeskLayout';
import type { Cohort, Lesson, LinkItem, Week } from '@/features/academy/types';

export function NeedCohort({ children }: { children: (cohortId: string) => React.ReactNode }) {
  const { cohortId } = useDeskCohort();
  if (!cohortId) return <Empty icon={CalendarRange} title="Create your first cohort" body="Everything on the desk belongs to a cohort." action={<Link to="/desk/cohorts" className="btn btn-primary">Go to cohorts</Link>} />;
  return <>{children(cohortId)}</>;
}

// ---------------------------------------------------------------- Overview
export function DeskOverview() {
  const { me, perms } = useAcademySession();
  const { cohortId } = useDeskCohort();
  const data = useAcademy(() => desk.overview(cohortId ?? undefined), [cohortId]);
  const hour = new Date().getHours();
  return (
    <>
      <PageTour id="desk-overview" />
      <p className="text-sm text-stone">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      <h1 className="font-serif text-[2.2rem] font-medium leading-tight md:text-[2.6rem]">Good {hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, {me?.name.split(' ')[0]}.</h1>
      <Async state={data} rows={5}>
        {(d) => (
          <div className="mt-6 space-y-6">
            <Card className="on-dark relative overflow-hidden bg-obsidian p-6 text-ivory">
              <div className="hero-orbit pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full border border-copper/20" aria-hidden />
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-copper">{d.cohort.name}</p>
              <p className="mt-2 font-serif text-2xl">{d.weekNow ? `Week ${d.weekNow} of ${d.totalWeeks}` : `Starts ${formatDay(d.cohort.startDate)}`}</p>
              <p className="mt-1 text-sm text-mist">{d.studentCount} active student{d.studentCount === 1 ? '' : 's'}{d.upcoming[0] ? ` · Week ${d.upcoming[0].week.index} opens ${formatWhen(d.upcoming[0].at)}` : ''}</p>
              {d.totalWeeks > 0 && <ProgressBar className="mt-4 max-w-md [&_div]:bg-white/10" value={d.weekNow} max={d.totalWeeks} label="Cohort progress" />}
            </Card>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 motion-stagger" data-tour="desk-counters">
              <Counter to="/desk/review" icon={ClipboardCheck} n={d.toReviewCount} label="to review" tone={d.toReviewCount ? 'accent' : 'neutral'} />
              {perms?.moderate && <Counter to="/desk/community" icon={MessagesSquare} n={d.unansweredCount} label="unanswered questions" tone={d.unansweredCount ? 'accent' : 'neutral'} />}
              {perms?.message && <Counter to="/desk/messages" icon={MessageCircle} n={d.dmUnread} label="unread messages" tone={d.dmUnread ? 'accent' : 'neutral'} />}
              <Counter to="/desk/students" icon={AlertTriangle} n={d.attention.length} label="need a check-in" tone={d.attention.length ? 'warn' : 'neutral'} />
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card className="p-5">
                <SectionHeading action={<Link to="/desk/review" className="text-sm font-medium text-accent-strong">All</Link>}>Waiting for feedback</SectionHeading>
                {d.toReview.length ? (
                  <ul className="divide-y divide-line">
                    {d.toReview.map((r) => (
                      <li key={r.submission.id}><Link to={`/desk/review/${r.assignment.id}?s=${r.submission.studentId}`} className="flex items-center gap-3 py-2.5 hover:text-accent-strong"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.student}</span><span className="block truncate text-xs text-stone">{r.assignment.title}</span></span><span className="text-xs text-stone">{relative(r.submission.submittedAt)}</span></Link></li>
                    ))}
                  </ul>
                ) : <p className="flex items-center gap-2 text-sm text-stone"><CheckCircle2 className="h-4 w-4 text-success" /> All caught up.</p>}
              </Card>
              <Card className="p-5">
                <SectionHeading action={<Link to="/desk/students" className="text-sm font-medium text-accent-strong">All students</Link>}>Students to check on</SectionHeading>
                {d.attention.length ? (
                  <ul className="divide-y divide-line">
                    {d.attention.map((s) => (
                      <li key={s.person.id}><Link to={`/desk/students/${s.person.id}`} className="flex items-center gap-3 py-2.5 hover:text-accent-strong"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{s.person.name}</span><span className="block text-xs text-stone">{s.overdue ? `${s.overdue} overdue · ` : ''}{s.lastActive ? `last active ${relative(s.lastActive)}` : 'hasn’t started'}</span></span></Link></li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-stone">Everyone is keeping up.</p>}
              </Card>
              {perms?.moderate && (
                <Card className="p-5">
                  <SectionHeading action={<Link to="/desk/community" className="text-sm font-medium text-accent-strong">Community</Link>}>Questions without a staff reply</SectionHeading>
                  {d.unanswered.length ? <ul className="divide-y divide-line">{d.unanswered.map((t) => <li key={t.id}><Link to={`/desk/community/${t.id}`} className="block py-2.5 hover:text-accent-strong"><span className="block truncate font-medium">{t.title}</span><span className="text-xs text-stone">Asked {relative(t.createdAt)}</span></Link></li>)}</ul> : <p className="flex items-center gap-2 text-sm text-stone"><CheckCircle2 className="h-4 w-4 text-success" /> Every question has a reply.</p>}
                </Card>
              )}
              <Card className="p-5">
                <SectionHeading>Recent enrolments</SectionHeading>
                {d.recentEnrolments.length ? <ul className="divide-y divide-line">{d.recentEnrolments.map((e) => <li key={e.enrolment.id} className="flex items-center justify-between gap-3 py-2.5"><span className="truncate">{e.name}</span><span className="flex items-center gap-2"><Pill tone={e.enrolment.status === 'active' ? 'success' : e.enrolment.status === 'revoked' ? 'danger' : 'warn'}>{e.enrolment.status === 'pending_payment' ? 'Awaiting payment' : e.enrolment.status === 'active' ? (e.enrolment.source === 'manual' ? 'Added by staff' : 'Paid') : 'Removed'}</Pill></span></li>)}</ul> : <p className="text-sm text-stone">None yet.</p>}
                {perms?.payments && d.pendingPayments > 0 && <Link to="/desk/payments" className="mt-3 inline-flex items-center gap-1.5 text-sm text-accent-strong"><CreditCard className="h-4 w-4" /> {d.pendingPayments} payment{d.pendingPayments === 1 ? '' : 's'} not finished</Link>}
              </Card>
            </div>
          </div>
        )}
      </Async>
    </>
  );
}

function Counter({ to, icon: Icon, n, label, tone }: { to: string; icon: typeof Users; n: number; label: string; tone: 'accent' | 'warn' | 'neutral' }) {
  return (
    <Link to={to} className={`lift flex flex-col items-start gap-2 rounded-lg border bg-paper p-4 sm:flex-row sm:items-center sm:gap-4 ${tone === 'accent' ? 'border-accent/30' : tone === 'warn' ? 'border-warn/40' : 'border-line'}`}>
      <span className={`grid h-11 w-11 place-items-center rounded-full ${tone === 'accent' ? 'bg-accent/10 text-accent' : tone === 'warn' ? 'bg-warn/10 text-warn' : 'bg-ink/5 text-stone'}`}><Icon className="h-5 w-5" /></span>
      <span><span className="block font-serif text-3xl leading-none tabular-nums">{n}</span><span className="text-sm text-stone">{label}</span></span>
    </Link>
  );
}

// ---------------------------------------------------------------- Cohorts
export function DeskCohorts() {
  const { perms } = useAcademySession();
  const { setCohortId } = useDeskCohort();
  const list = useAcademy(() => desk.cohorts());
  const [editing, setEditing] = useState<Cohort | 'new' | null>(null);
  return (
    <>
      <PageTitle eyebrow="Cohorts" title="Classes and dates" intro="Each cohort is one class that moves through the twelve weeks together. Past cohorts keep their own copy of the lessons." actions={perms?.cohorts && <button className="btn btn-primary press" onClick={() => setEditing('new')} data-tour="new-cohort"><Plus className="h-4 w-4" /> New cohort</button>} />
      <PageTour id="desk-cohorts" />
      <Async state={list} empty={(l) => (l.length ? null : <Empty icon={CalendarRange} title="No cohorts yet" />)}>
        {(items) => (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 motion-stagger">
            {items.map(({ cohort: c, phase, students }) => (
              <Card as="li" key={c.id} className="p-5">
                <div className="flex items-start justify-between gap-3"><p className="font-serif text-xl">{c.name}</p><Pill tone={phase === 'running' ? 'success' : phase === 'upcoming' ? 'accent' : 'neutral'}>{phase === 'running' ? 'Running' : phase === 'upcoming' ? 'Upcoming' : 'Finished'}</Pill></div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div><dt className="text-stone">Dates</dt><dd>{formatDay(c.startDate)} – {formatDay(c.endDate)}</dd></div>
                  <div><dt className="text-stone">Students</dt><dd>{students} of {c.capacity}</dd></div>
                  <div><dt className="text-stone">Price</dt><dd>{money(c.priceNGN, 'NGN')}{c.priceUSD ? ` · ${money(c.priceUSD, 'USD')}` : ''}</dd></div>
                  <div><dt className="text-stone">Enrolment</dt><dd>{c.enrolOpen ? 'Open' : 'Closed'}</dd></div>
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button className="btn btn-outline btn-sm" onClick={() => setCohortId(c.id)}>Work on this cohort</button>
                  {perms?.cohorts && <button className="btn btn-ghost btn-sm" onClick={() => setEditing(c)}><Pencil className="h-4 w-4" /> Edit</button>}
                </div>
              </Card>
            ))}
          </ul>
        )}
      </Async>
      {editing && <CohortForm cohort={editing === 'new' ? null : editing} others={list.data?.map((x) => x.cohort) ?? []} onClose={() => setEditing(null)} onSaved={(c) => { setCohortId(c.id); setEditing(null); }} />}
    </>
  );
}

function CohortForm({ cohort, others, onClose, onSaved }: { cohort: Cohort | null; others: Cohort[]; onClose: () => void; onSaved: (c: Cohort) => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    name: cohort?.name ?? '', startDate: cohort?.startDate ?? '', endDate: cohort?.endDate ?? '', priceNGN: String(cohort?.priceNGN ?? 25000), priceUSD: cohort?.priceUSD ? String(cohort.priceUSD) : '',
    capacity: String(cohort?.capacity ?? 30), enrolOpen: cohort?.enrolOpen ?? false, releaseHour: String(cohort?.releaseHour ?? 8),
  });
  const [copyFrom, setCopyFrom] = useState(others[0]?.id ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErrors({});
    try {
      const saved = await desk.saveCohort({ id: cohort?.id, name: f.name, startDate: f.startDate, endDate: f.endDate, priceNGN: Number(f.priceNGN), priceUSD: f.priceUSD ? Number(f.priceUSD) : null, capacity: Number(f.capacity) || 30, enrolOpen: f.enrolOpen, releaseHour: Number(f.releaseHour) }, cohort ? null : copyFrom || null);
      toast(cohort ? 'Cohort saved' : 'Cohort created'); onSaved(saved);
    } catch (err) { if (err instanceof AppError && err.fields) setErrors(err.fields); else toast(userMessage(err), 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={cohort ? 'Edit cohort' : 'New cohort'} size="lg">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Name" id="c-name" error={errors.name} hint="For example “March 2027 class”."><input id="c-name" className="input" value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="First day" id="c-start" error={errors.startDate}><input id="c-start" type="date" className="input" value={f.startDate} onChange={(e) => set('startDate', e.target.value)} /></Field>
          <Field label="Last day of access" id="c-end" error={errors.endDate}><input id="c-end" type="date" className="input" value={f.endDate} onChange={(e) => set('endDate', e.target.value)} /></Field>
          <Field label="Price in naira" id="c-ngn" error={errors.priceNGN}><input id="c-ngn" inputMode="numeric" className="input" value={f.priceNGN} onChange={(e) => set('priceNGN', e.target.value.replace(/\D/g, ''))} /></Field>
          <Field label="Price in dollars (optional)" id="c-usd" hint="Leave empty to accept naira only."><input id="c-usd" inputMode="numeric" className="input" value={f.priceUSD} onChange={(e) => set('priceUSD', e.target.value.replace(/\D/g, ''))} /></Field>
          <Field label="Places" id="c-cap"><input id="c-cap" inputMode="numeric" className="input" value={f.capacity} onChange={(e) => set('capacity', e.target.value.replace(/\D/g, ''))} /></Field>
          <Field label="Each week opens at" id="c-hour" hint="Lagos time"><select id="c-hour" className="input" value={f.releaseHour} onChange={(e) => set('releaseHour', e.target.value)}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{new Date(2026, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' })}</option>)}</select></Field>
        </div>
        <Toggle on={f.enrolOpen} onChange={(v) => set('enrolOpen', v)} label="Open for enrolment" description="When on, this cohort appears on the website with an Enrol button." />
        {!cohort && others.length > 0 && (
          <Field label="Start from" id="c-copy" hint="Copies weeks, lessons, assignments and prompts. You can change them afterwards without touching the old cohort.">
            <select id="c-copy" className="input" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}><option value="">An empty curriculum</option>{others.map((o) => <option key={o.id} value={o.id}>Copy of {o.name}</option>)}</select>
          </Field>
        )}
        <div className="flex justify-end gap-2 pt-2"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary press" disabled={busy}>{busy && <Spinner />} {cohort ? 'Save' : 'Create cohort'}</button></div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Curriculum
export function DeskCurriculum() {
  return <NeedCohort>{(id) => <Curriculum cohortId={id} />}</NeedCohort>;
}

function Curriculum({ cohortId }: { cohortId: string }) {
  const { perms } = useAcademySession();
  const toast = useToast();
  const navigate = useNavigate();
  const data = useAcademy(() => desk.curriculum(cohortId), [cohortId]);
  const [openWeek, setOpenWeek] = useState<string | null>(null);
  const [editWeek, setEditWeek] = useState<Week | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'week' | 'lesson'; id: string; title: string } | null>(null);
  const edit = !!perms?.lessons;
  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { await fn(); if (ok) toast(ok); } catch (e) { toast(userMessage(e), 'error'); } };
  const addLesson = async (weekId: string) => { const l = await desk.saveLesson({ weekId, title: 'New lesson' }); navigate(`/desk/lessons/${l.id}`); };
  return (
    <>
      <PageTitle eyebrow="Curriculum" title="Weeks and lessons" intro="Lessons open automatically each week. Drafts and hidden lessons stay out of sight until you publish them." actions={edit && <button className="btn btn-outline press" onClick={() => run(() => desk.saveWeek({ cohortId }), 'Week added')}><Plus className="h-4 w-4" /> Add a week</button>} />
      <PageTour id="desk-curriculum" />
      <Async state={data} rows={6} empty={(d) => (d.weeks.length ? null : <Empty title="No weeks yet" body="Add the first week to start building." />)}>
        {(d) => (
          <ol className="space-y-3" data-tour="weeks">
            {d.weeks.map(({ week: w, releaseAt, released, lessons, assignments }, wi) => {
              const isOpen = openWeek === w.id || (openWeek === null && wi === 0);
              return (
                <Card as="li" key={w.id} className={`overflow-hidden ${w.hidden ? 'opacity-70' : ''}`}>
                  <div className="flex flex-wrap items-center gap-2 p-4">
                    <button className="flex min-w-0 flex-1 basis-[14rem] items-center gap-3 text-left" onClick={() => setOpenWeek(isOpen ? '' : w.id)} aria-expanded={isOpen}>
                      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full font-serif text-lg ${released ? 'bg-accent text-white' : 'bg-ink/5 text-stone'}`}>{w.index}</span>
                      <span className="min-w-0"><span className="block truncate font-medium">{w.title}</span><span className="block text-xs text-stone">{w.courseCode} · {lessons.length} lesson{lessons.length === 1 ? '' : 's'} · {released ? 'open since' : 'opens'} {formatWhen(releaseAt)}{w.releaseOverride ? ' (custom date)' : ''}</span></span>
                      <ChevronDown className={`ml-auto h-5 w-5 shrink-0 text-stone transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {w.hidden && <Pill tone="warn">Hidden</Pill>}
                    {edit && (
                      <div className="ml-auto flex shrink-0 items-center">
                        <IconBtn label="Move week up" onClick={() => run(() => desk.moveWeek(w.id, -1))} disabled={wi === 0}><ArrowUp className="h-4 w-4" /></IconBtn>
                        <IconBtn label="Move week down" onClick={() => run(() => desk.moveWeek(w.id, 1))} disabled={wi === d.weeks.length - 1}><ArrowDown className="h-4 w-4" /></IconBtn>
                        <IconBtn label="Edit week" onClick={() => setEditWeek(w)}><Pencil className="h-4 w-4" /></IconBtn>
                      </div>
                    )}
                  </div>
                  {isOpen && (
                    <div className="motion-fade border-t border-line bg-ivory/50 p-4">
                      {w.summary && <p className="mb-3 text-sm text-stone">{w.summary}</p>}
                      {lessons.length ? (
                        <ul className="space-y-2">
                          {lessons.map(({ lesson: l, watched }, li) => (
                            <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-line bg-paper p-3">
                              {l.videoMediaId || l.videoUrl ? <Video className="h-4 w-4 shrink-0 text-accent" /> : <FileText className="h-4 w-4 shrink-0 text-stone" />}
                              <Link to={`/desk/lessons/${l.id}`} className="min-w-0 flex-1 basis-[11rem]"><span className="block truncate font-medium hover:text-accent-strong">{l.title}</span><span className="text-xs text-stone">{l.durationSec ? minutesLabel(l.durationSec) : 'No recording yet'} · {d.students ? `${watched} of ${d.students} finished` : 'no students yet'}</span></Link>
                              {l.status === 'draft' ? <Pill tone="warn">Draft</Pill> : l.hidden ? <Pill>Hidden</Pill> : <Pill tone="success">Published</Pill>}
                              <div className="ml-auto flex shrink-0 items-center">
                                <Link to={`/desk/preview/${l.id}`} className="rounded p-1.5 text-stone hover:bg-ink/5 hover:text-ink" aria-label={`Preview ${l.title}`} data-tip="Preview as a student"><span className="inline-flex items-center gap-1 text-xs font-medium"><Eye className="h-4 w-4" /> Preview</span></Link>
                                {edit && <>
                                  <IconBtn label="Move lesson up" onClick={() => run(() => desk.moveLesson(l.id, -1))} disabled={li === 0}><ArrowUp className="h-4 w-4" /></IconBtn>
                                  <IconBtn label="Move lesson down" onClick={() => run(() => desk.moveLesson(l.id, 1))} disabled={li === lessons.length - 1}><ArrowDown className="h-4 w-4" /></IconBtn>
                                  <IconBtn label={l.hidden ? 'Show lesson' : 'Hide lesson'} onClick={() => run(() => desk.saveLesson({ id: l.id, weekId: w.id, hidden: !l.hidden }), l.hidden ? 'Lesson visible' : 'Lesson hidden')}>{l.hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</IconBtn>
                                  <IconBtn label="Delete lesson" danger onClick={() => setConfirm({ kind: 'lesson', id: l.id, title: l.title })}><Trash2 className="h-4 w-4" /></IconBtn>
                                </>}
                              </div>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="text-sm text-stone">No lessons in this week yet.</p>}
                      {assignments.length > 0 && <p className="mt-3 text-sm text-stone">Work due: {assignments.map((a) => <Link key={a.id} to={`/desk/review/${a.id}`} className="mr-2 text-accent-strong underline underline-offset-2">{a.title}</Link>)}</p>}
                      {edit && <div className="mt-3 flex flex-wrap gap-2"><button className="btn btn-outline btn-sm press" onClick={() => run(() => addLesson(w.id))}><Plus className="h-4 w-4" /> Add a lesson</button>{!lessons.length && <button className="btn btn-ghost btn-sm text-danger" onClick={() => setConfirm({ kind: 'week', id: w.id, title: w.title })}><Trash2 className="h-4 w-4" /> Delete week</button>}</div>}
                    </div>
                  )}
                </Card>
              );
            })}
          </ol>
        )}
      </Async>
      {editWeek && <WeekForm week={editWeek} onClose={() => setEditWeek(null)} />}
      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} danger title={confirm?.kind === 'week' ? 'Delete this week?' : 'Delete this lesson?'} body={<>“{confirm?.title}” will be removed. Students’ progress on it is kept in the records.</>} confirmLabel="Delete"
        onConfirm={() => { const c = confirm!; setConfirm(null); void run(() => (c.kind === 'week' ? desk.deleteWeek(c.id) : desk.deleteLesson(c.id)), 'Deleted'); }} />
    </>
  );
}

function IconBtn({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
  return <button type="button" className={`rounded p-1.5 text-stone disabled:opacity-30 ${danger ? 'hover:bg-danger/10 hover:text-danger' : 'hover:bg-ink/5 hover:text-ink'}`} onClick={onClick} disabled={disabled} aria-label={label} data-tip={label}>{children}</button>;
}

function WeekForm({ week, onClose }: { week: Week; onClose: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ title: week.title, summary: week.summary, courseCode: week.courseCode, workDue: week.workDue, hidden: week.hidden, override: week.releaseOverride ? week.releaseOverride.slice(0, 16) : '' });
  const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await desk.saveWeek({ id: week.id, cohortId: week.cohortId, title: f.title, summary: f.summary, courseCode: f.courseCode, workDue: f.workDue, hidden: f.hidden, releaseOverride: f.override ? new Date(f.override).toISOString() : null }); toast('Week saved'); onClose(); }
    catch (err) { toast(userMessage(err), 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={`Week ${week.index}`} size="lg">
      <form onSubmit={save} className="space-y-4">
        <Field label="Title" id="w-title"><input id="w-title" className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="What this week covers" id="w-sum"><textarea id="w-sum" className="input min-h-20" value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} /></Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Course" id="w-code"><select id="w-code" className="input" value={f.courseCode} onChange={(e) => setF({ ...f, courseCode: e.target.value })}>{['SMM 101', 'CCC 102', 'PBM 104', 'GPS 105'].map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Open on a different date" id="w-ov" hint="Leave empty to follow the weekly schedule."><input id="w-ov" type="datetime-local" className="input" value={f.override} onChange={(e) => setF({ ...f, override: e.target.value })} /></Field>
        </div>
        <Field label="Work due (shown on the outline)" id="w-due"><input id="w-due" className="input" value={f.workDue} onChange={(e) => setF({ ...f, workDue: e.target.value })} /></Field>
        <Toggle on={f.hidden} onChange={(v) => setF({ ...f, hidden: v })} label="Hide this week from students" />
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary press" disabled={busy}>{busy && <Spinner />} Save week</button></div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Lesson editor
export function DeskLessonEditor() {
  const { lessonId = '' } = useParams();
  const data = useAcademy(() => desk.lesson(lessonId), [lessonId]);
  return <Async state={data} rows={6}>{(d) => <LessonForm key={d.lesson.id + d.lesson.updatedAt.slice(0, 0)} d={d} />}</Async>;
}

type LessonData = Awaited<ReturnType<typeof desk.lesson>>;
function LessonForm({ d }: { d: LessonData }) {
  const { perms } = useAcademySession();
  const toast = useToast();
  const [l, setL] = useState<Lesson>(d.lesson);
  const [objectives, setObjectives] = useState(d.lesson.objectives.join('\n'));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const readOnly = !perms?.lessons;
  const set = <K extends keyof Lesson>(k: K, v: Lesson[K]) => { setL((x) => ({ ...x, [k]: v })); setDirty(true); };
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const save = async (status?: Lesson['status']) => {
    setBusy(true); setErrors({});
    try {
      await desk.saveLesson({ ...l, status: status ?? l.status, objectives: objectives.split('\n').map((s) => s.trim()).filter(Boolean), links: l.links.filter((x) => x.url.trim()) });
      if (status) setL((x) => ({ ...x, status }));
      setDirty(false); toast(status === 'published' ? 'Published. Students see it when the week opens.' : status === 'draft' ? 'Moved back to draft' : 'Saved');
    } catch (err) { if (err instanceof AppError && err.fields) setErrors(err.fields); toast(userMessage(err), 'error'); } finally { setBusy(false); }
  };
  const upload = async (file: File, kind: 'video' | 'audio' | 'resource') => {
    setUploading(kind);
    try {
      const item = await media.upload(file, 'lesson');
      if (kind === 'video') { set('videoMediaId', item.id); set('videoUrl', null); readDuration(file, (s) => set('durationSec', s)); }
      else if (kind === 'audio') { set('audioMediaId', item.id); set('audioUrl', null); }
      else set('resources', [...l.resources, { mediaId: item.id, label: file.name.replace(/\.[^.]+$/, '') }]);
      toast(`${file.name} uploaded`);
    } catch (err) { toast(userMessage(err), 'error'); } finally { setUploading(null); }
  };
  const links = l.links;
  const setLink = (i: number, patch: Partial<LinkItem>) => set('links', links.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="pb-24">
      <PageTour id="desk-lesson" />
      <Link to="/desk/curriculum" className="mb-4 inline-flex items-center gap-1 text-sm text-stone hover:text-ink"><ArrowLeft className="h-4 w-4" /> Curriculum</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">{d.cohort.name} · Week {d.week.index}</p><h1 className="mt-1 font-serif text-3xl font-medium">{l.title || 'Untitled lesson'}</h1></div>
        <div className="flex items-center gap-2">{l.status === 'draft' ? <Pill tone="warn">Draft</Pill> : <Pill tone="success">Published</Pill>}<Link to={`/desk/preview/${l.id}`} className="btn btn-outline btn-sm"><Eye className="h-4 w-4" /> Preview</Link></div>
      </div>
      <fieldset disabled={readOnly} className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card className="space-y-4 p-5">
            <Field label="Lesson title" id="l-title" error={errors.title}><input id="l-title" className="input text-lg" value={l.title} onChange={(e) => set('title', e.target.value)} /></Field>
            <Field label="Short summary" id="l-sum" hint="One or two sentences students see first."><textarea id="l-sum" className="input min-h-20" value={l.summary} onChange={(e) => set('summary', e.target.value)} /></Field>
            <Field label="What students will learn" id="l-obj" hint="One point per line."><textarea id="l-obj" className="input min-h-24" value={objectives} onChange={(e) => { setObjectives(e.target.value); setDirty(true); }} /></Field>
          </Card>
          <Card className="space-y-2 p-5"><p className="field-label" id="l-mat-l">Lesson notes</p><RichText id="l-mat" label="Lesson notes" value={l.materialsHtml} onChange={(v) => set('materialsHtml', v)} placeholder="Notes, steps and examples for this lesson" /></Card>
          <Card className="space-y-2 p-5"><p className="field-label">Case scenario</p><RichText id="l-case" label="Case scenario" value={l.caseScenarioHtml} onChange={(v) => set('caseScenarioHtml', v)} placeholder="A real situation for students to think through" /></Card>
          <Card className="space-y-2 p-5"><Field label="Transcript" id="l-tr" hint="Helps students who can’t listen right now, and makes lessons searchable."><textarea id="l-tr" className="input min-h-32" value={l.transcript} onChange={(e) => set('transcript', e.target.value)} /></Field></Card>
        </div>
        <div className="space-y-5">
          <Card className="space-y-4 p-5" data-tour="lesson-media">
            <p className="font-serif text-lg">Recording</p>
            <MediaSlot icon={Video} label="Video" info={d.lesson.videoMediaId === l.videoMediaId ? d.video : null} hasSample={!!l.videoUrl} changed={l.videoMediaId !== d.lesson.videoMediaId} busy={uploading === 'video'} accept="video/*" onFile={(f) => upload(f, 'video')} onClear={() => { set('videoMediaId', null); set('videoUrl', null); }} />
            <MediaSlot icon={Headphones} label="Audio (for data saving)" info={d.lesson.audioMediaId === l.audioMediaId ? d.audio : null} hasSample={!!l.audioUrl} changed={l.audioMediaId !== d.lesson.audioMediaId} busy={uploading === 'audio'} accept="audio/*" onFile={(f) => upload(f, 'audio')} onClear={() => { set('audioMediaId', null); set('audioUrl', null); }} />
            <Field label="Length in minutes" id="l-dur" hint="Filled in for you when you upload a video."><input id="l-dur" inputMode="numeric" className="input" value={Math.round(l.durationSec / 60) || ''} onChange={(e) => set('durationSec', (Number(e.target.value.replace(/\D/g, '')) || 0) * 60)} /></Field>
            <p className="text-xs text-stone">Practice mode keeps uploads in this browser. When the academy goes live, recordings go to a private video host so they stream quickly and can’t be downloaded.</p>
          </Card>
          <Card className="space-y-3 p-5">
            <p className="font-serif text-lg">Files for students</p>
            {l.resources.length ? <ul className="space-y-2">{l.resources.map((r, i) => (
              <li key={r.mediaId} className="flex items-center gap-2"><FileText className="h-4 w-4 shrink-0 text-accent" /><input className="input flex-1 py-1.5 text-sm" value={r.label} onChange={(e) => set('resources', l.resources.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} aria-label="File label" /><IconBtn label="Remove file" danger onClick={() => set('resources', l.resources.filter((_, j) => j !== i))}><X className="h-4 w-4" /></IconBtn></li>
            ))}</ul> : <p className="text-sm text-stone">Slides, templates or worksheets.</p>}
            <label className="btn btn-outline btn-sm cursor-pointer">{uploading === 'resource' ? <Spinner /> : <Upload className="h-4 w-4" />} Add a file<input type="file" className="sr-only" accept=".pdf,.doc,.docx,.ppt,.pptx,image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f, 'resource'); e.target.value = ''; }} /></label>
          </Card>
          <Card className="space-y-3 p-5">
            <p className="font-serif text-lg">Links</p>
            {links.map((x, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto] gap-2">
                <div className="space-y-1.5"><input className="input py-1.5 text-sm" value={x.label} onChange={(e) => setLink(i, { label: e.target.value })} placeholder="Label" aria-label={`Link ${i + 1} label`} /><input className="input py-1.5 text-sm" value={x.url} onChange={(e) => setLink(i, { url: e.target.value })} placeholder="https://…" aria-label={`Link ${i + 1} address`} /></div>
                <IconBtn label="Remove link" danger onClick={() => set('links', links.filter((_, j) => j !== i))}><X className="h-4 w-4" /></IconBtn>
              </div>
            ))}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('links', [...links, { label: '', url: '' }])}><Plus className="h-4 w-4" /> Add a link</button>
          </Card>
          <div><Toggle on={l.hidden} onChange={(v) => set('hidden', v)} label="Hide from students" description="Keeps the lesson out of sight even after its week opens." /></div>
        </div>
      </fieldset>
      {!readOnly && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 backdrop-blur lg:left-[16.5rem]">
          <div className="mx-auto flex max-w-6xl items-center justify-end gap-2 px-4 py-3 md:px-8">
            <span className="mr-auto text-sm text-stone" aria-live="polite">{dirty ? 'Unsaved changes' : `Saved · edited ${relative(l.updatedAt)}`}</span>
            <button className="btn btn-outline press" onClick={() => save()} disabled={busy || !dirty}>{busy ? <Spinner /> : <Save className="h-4 w-4" />} Save</button>
            {l.status === 'draft' ? <button className="btn btn-primary press" onClick={() => save('published')} disabled={busy} data-tour="publish"><PlayCircle className="h-4 w-4" /> Publish</button> : <button className="btn btn-ghost" onClick={() => save('draft')} disabled={busy}>Move to draft</button>}
          </div>
        </div>
      )}
    </div>
  );
}

function readDuration(file: File, cb: (sec: number) => void) {
  try {
    const url = URL.createObjectURL(file); const v = document.createElement('video');
    v.preload = 'metadata'; v.onloadedmetadata = () => { if (Number.isFinite(v.duration)) cb(Math.round(v.duration)); URL.revokeObjectURL(url); };
    v.src = url;
  } catch { /* duration can be typed instead */ }
}

function MediaSlot({ icon: Icon, label, info, hasSample, changed, busy, accept, onFile, onClear }: { icon: typeof Video; label: string; info: LessonData['video']; hasSample: boolean; changed: boolean; busy: boolean; accept: string; onFile: (f: File) => void; onClear: () => void }) {
  const present = info || hasSample || changed;
  return (
    <div className="rounded-md border border-line p-3">
      <p className="flex items-center gap-2 text-sm font-medium"><Icon className="h-4 w-4 text-accent" />{label}</p>
      <p className="mt-1 truncate text-sm text-stone">{info ? `${info.filename} · ${formatBytes(info.sizeBytes)}` : changed ? 'New file ready. Save to keep it.' : hasSample ? 'Sample recording (placeholder)' : 'Nothing uploaded yet'}</p>
      <div className="mt-2 flex gap-2">
        <label className="btn btn-outline btn-sm cursor-pointer">{busy ? <Spinner /> : <Upload className="h-4 w-4" />} {present ? 'Replace' : 'Upload'}<input type="file" className="sr-only" accept={accept} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} /></label>
        {present && <button type="button" className="btn btn-ghost btn-sm" onClick={onClear}>Remove</button>}
      </div>
    </div>
  );
}

