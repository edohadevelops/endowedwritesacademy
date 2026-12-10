import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpenCheck, Plus, Pencil, Trash2, Search, Download, Video, CalendarPlus, ExternalLink, Copy, Printer, TrendingDown, Sparkles, MessagesSquare,
  CheckCircle2, AlertTriangle, Eye, Film,
} from 'lucide-react';
import { desk } from '@/features/academy/api';
import { useAcademy, useAcademySession, Async, PageTitle, Card, Empty, Pill, Field, Spinner, SectionHeading, ProgressBar } from '@/features/academy/ui';
import { formatWhen, formatDay } from '@/features/academy/rules';
import { AppError, userMessage } from '@/lib/data/errors';
import { useToast } from '@/components/ui/Toast';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { NeedCohort } from './DeskTeach';
import type { AnswerEntry, LiveSession } from '@/features/academy/types';

// ---------------------------------------------------------------- Answer library
export function DeskAnswers() {
  const toast = useToast();
  const list = useAcademy(() => desk.answers());
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<AnswerEntry | 'new' | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const shown = useMemo(() => (list.data ?? []).filter((a) => !q || `${a.question} ${a.answer}`.toLowerCase().includes(q.toLowerCase())), [list.data, q]);
  const importFaqs = async () => { try { const n = await desk.importFaqs(); toast(n ? `${n} FAQ answer${n === 1 ? '' : 's'} added` : 'Your FAQs are already in the library'); } catch (e) { toast(userMessage(e), 'error'); } };
  return (
    <>
      <PageTitle eyebrow="Answer library" title="Answers you’ve already given" intro="When a student messages you, the desk suggests matching answers from here. Only you see suggestions, and nothing is sent unless you send it. Your replies are added as you go, and answers you mark as wrong are suggested less."
        actions={<div className="flex flex-wrap gap-2"><button className="btn btn-outline press" onClick={importFaqs}><Download className="h-4 w-4" /> Add my FAQs</button><button className="btn btn-primary press" onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> Add an answer</button></div>} />
      <div className="relative mb-4"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone" /><input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search questions and answers" aria-label="Search the answer library" /></div>
      <Async state={list} empty={(l) => (l.length ? null : <Empty icon={BookOpenCheck} title="Your library is empty" body="Press “Add my FAQs” to start, or just reply to students as usual. Your answers to questions are saved here automatically." />)}>
        {() => shown.length ? (
          <ul className="space-y-3">
            {shown.map((a) => {
              const retired = a.dismissals >= 3 && a.dismissals > a.uses * 2;
              return (
                <Card as="li" key={a.id} className={`p-5 ${retired ? 'opacity-60' : ''}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 basis-[18rem]">
                      <p className="text-xs font-semibold uppercase tracking-wider text-stone">{a.topicLabel}</p>
                      <p className="mt-1 font-medium">“{a.question}”</p>
                      <p className="mt-2 whitespace-pre-line text-sm text-ink/90">{a.answer}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button className="rounded p-1.5 text-stone hover:bg-ink/5 hover:text-ink" onClick={() => setEditing(a)} aria-label="Edit answer"><Pencil className="h-4 w-4" /></button>
                      <button className="rounded p-1.5 text-stone hover:bg-danger/10 hover:text-danger" onClick={() => setDel(a.id)} aria-label="Delete answer"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </div>
                  <p className="mt-3 flex flex-wrap gap-2 text-xs">
                    <Pill tone="accent">Asked {a.askedCount}×</Pill>
                    <Pill tone="success">Used {a.uses}×</Pill>
                    {a.dismissals > 0 && <Pill tone="warn">Marked wrong {a.dismissals}×</Pill>}
                    {retired && <Pill tone="danger">No longer suggested</Pill>}
                  </p>
                </Card>
              );
            })}
          </ul>
        ) : <Empty title="Nothing matches" />}
      </Async>
      {editing && <AnswerForm entry={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger title="Delete this answer?" body="It won’t be suggested again." confirmLabel="Delete" onConfirm={async () => { await desk.deleteAnswer(del!); setDel(null); toast('Deleted'); }} />
    </>
  );
}

function AnswerForm({ entry, onClose }: { entry: AnswerEntry | null; onClose: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ question: entry?.question ?? '', answer: entry?.answer ?? '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErrors({});
    try { await desk.saveAnswer({ id: entry?.id, ...f }); toast('Answer saved'); onClose(); }
    catch (err) { if (err instanceof AppError && err.fields) setErrors(err.fields); else toast(userMessage(err), 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={entry ? 'Edit answer' : 'Add an answer'} size="lg">
      <form onSubmit={save} className="space-y-4" noValidate>
        <Field label="The question" id="ans-q" error={errors.question} hint="Write it the way a student might ask. Different wording still matches."><input id="ans-q" className="input" value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} autoFocus /></Field>
        <Field label="Your answer" id="ans-a" error={errors.answer}><textarea id="ans-a" className="input min-h-32" value={f.answer} onChange={(e) => setF({ ...f, answer: e.target.value })} /></Field>
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary press" disabled={busy}>{busy && <Spinner />} Save</button></div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Live sessions
export function DeskLive() {
  return <NeedCohort>{(id) => <Live cohortId={id} />}</NeedCohort>;
}

function Live({ cohortId }: { cohortId: string }) {
  const { perms } = useAcademySession();
  const toast = useToast();
  const list = useAcademy(() => desk.sessions(cohortId), [cohortId]);
  const [editing, setEditing] = useState<LiveSession | 'new' | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const now = Date.now();
  const upcoming = (list.data ?? []).filter((x) => new Date(x.startsAt).getTime() + x.durationMin * 60_000 >= now);
  const past = (list.data ?? []).filter((x) => new Date(x.startsAt).getTime() + x.durationMin * 60_000 < now).reverse();
  return (
    <>
      <PageTitle eyebrow="Live sessions" title="Live classes" intro="Create the meeting in Google Meet or Zoom as you normally would, then paste the link here. Students get a notification and a Join button that opens 15 minutes before the start. No one signs into anything here."
        actions={perms?.announce && <button className="btn btn-primary press" onClick={() => setEditing('new')} data-tour="new-live"><CalendarPlus className="h-4 w-4" /> Schedule a session</button>} />
      <Async state={list} empty={(l) => (l.length ? null : <Empty icon={Video} title="No live sessions yet" body="Schedule one and the whole class is told straight away." />)}>
        {() => (
          <div className="space-y-8">
            {upcoming.length > 0 && <section><SectionHeading>Coming up</SectionHeading><ul className="space-y-3">{upcoming.map((x) => <SessionRow key={x.id} s={x} onEdit={() => setEditing(x)} onDelete={() => setDel(x.id)} canEdit={!!perms?.announce} />)}</ul></section>}
            {past.length > 0 && <section><SectionHeading>Past sessions</SectionHeading><ul className="space-y-3">{past.map((x) => <SessionRow key={x.id} s={x} past onEdit={() => setEditing(x)} onDelete={() => setDel(x.id)} canEdit={!!perms?.announce} />)}</ul></section>}
          </div>
        )}
      </Async>
      {editing && <SessionForm cohortId={cohortId} s={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger title="Cancel this session?" body="It will disappear from students’ pages. Let them know in an announcement if it was soon." confirmLabel="Cancel session" onConfirm={async () => { await desk.deleteSession(del!); setDel(null); toast('Session cancelled'); }} />
    </>
  );
}

function SessionRow({ s, past = false, canEdit, onEdit, onDelete }: { s: LiveSession; past?: boolean; canEdit: boolean; onEdit: () => void; onDelete: () => void }) {
  return (
    <Card as="li" className="flex flex-wrap items-center gap-4 p-5">
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-lg ${past ? 'bg-ink/5 text-stone' : 'bg-obsidian text-copper'}`}><Video className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1 basis-[16rem]">
        <p className="font-medium">{s.title}</p>
        <p className="text-sm text-stone">{formatWhen(s.startsAt)} · {s.durationMin} min</p>
        {s.description && <p className="mt-1 line-clamp-2 text-sm">{s.description}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {past ? (s.recordingUrl ? <a href={s.recordingUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm"><Film className="h-4 w-4" /> Recording</a> : canEdit && <button className="btn btn-outline btn-sm" onClick={onEdit}><Film className="h-4 w-4" /> Add recording</button>)
          : <a href={s.joinUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm"><ExternalLink className="h-4 w-4" /> Open meeting link</a>}
        {canEdit && <button className="rounded p-1.5 text-stone hover:bg-ink/5 hover:text-ink" onClick={onEdit} aria-label={`Edit ${s.title}`}><Pencil className="h-4 w-4" /></button>}
        {canEdit && !past && <button className="rounded p-1.5 text-stone hover:bg-danger/10 hover:text-danger" onClick={onDelete} aria-label={`Cancel ${s.title}`}><Trash2 className="h-4 w-4" /></button>}
      </div>
    </Card>
  );
}

function SessionForm({ cohortId, s, onClose }: { cohortId: string; s: LiveSession | null; onClose: () => void }) {
  const toast = useToast();
  const toLocal = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const [f, setF] = useState({ title: s?.title ?? '', description: s?.description ?? '', startsAt: s ? toLocal(s.startsAt) : '', durationMin: String(s?.durationMin ?? 60), joinUrl: s?.joinUrl ?? '', recordingUrl: s?.recordingUrl ?? '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErrors({});
    try { await desk.saveSession({ id: s?.id, cohortId, title: f.title, description: f.description, startsAt: f.startsAt, durationMin: Number(f.durationMin), joinUrl: f.joinUrl, recordingUrl: f.recordingUrl || null }); toast(s ? 'Session updated' : 'Session scheduled. The class has been told.'); onClose(); }
    catch (err) { if (err instanceof AppError && err.fields) setErrors(err.fields); else toast(userMessage(err), 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={s ? 'Edit live session' : 'Schedule a live session'} size="lg">
      <form onSubmit={save} className="space-y-4" noValidate>
        <Field label="Title" id="ls-title" error={errors.title}><input id="ls-title" className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Week 4 Q&A" autoFocus /></Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_9rem]">
          <Field label="Date and time" id="ls-when" error={errors.startsAt} hint="In your own time zone. Students see it in theirs."><input id="ls-when" type="datetime-local" className="input" value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} /></Field>
          <Field label="Length" id="ls-len"><select id="ls-len" className="input" value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: e.target.value })}>{[30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}</select></Field>
        </div>
        <Field label="Meeting link" id="ls-url" error={errors.joinUrl} hint="Copy it from Google Meet, Zoom or any meeting app."><input id="ls-url" type="url" inputMode="url" className="input" value={f.joinUrl} onChange={(e) => setF({ ...f, joinUrl: e.target.value })} placeholder="https://meet.google.com/…" /></Field>
        <Field label="What it’s about (optional)" id="ls-desc"><textarea id="ls-desc" className="input min-h-20" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        {s && <Field label="Recording link (after the session)" id="ls-rec" error={errors.recordingUrl}><input id="ls-rec" type="url" inputMode="url" className="input" value={f.recordingUrl} onChange={(e) => setF({ ...f, recordingUrl: e.target.value })} placeholder="https://…" /></Field>}
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary press" disabled={busy}>{busy && <Spinner />} {s ? 'Save' : 'Schedule and tell the class'}</button></div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Cohort report
export function DeskReport() {
  return <NeedCohort>{(id) => <Report cohortId={id} />}</NeedCohort>;
}

type ReportData = Awaited<ReturnType<typeof desk.report>>;

function reportText(r: ReportData): string {
  const L: string[] = [];
  L.push(`COHORT REPORT: ${r.cohort.name}`, `${formatDay(r.cohort.startDate)} to ${formatDay(r.cohort.endDate)} · ${r.students} active students · generated ${formatWhen(r.generatedAt)}`, '');
  L.push('LESSONS (share of students who finished every lesson in the week)');
  r.weekly.forEach((w) => L.push(`  Week ${w.index}: ${w.finishedPct}%  ${w.title}${w.current ? ' (in progress)' : ''}`));
  if (r.dropOff) L.push(`  Biggest drop: week ${r.dropOff.index}`);
  if (r.leastFinished.length) L.push(`  Least finished: ${r.leastFinished.map((l) => `${l.title} (${l.completedPct}%)`).join('; ')}`);
  L.push('', 'ASSIGNMENTS (on time / late / missing)');
  r.assignments.filter((a) => !a.notDueYet).forEach((a) => L.push(`  ${a.title}: ${a.onTimePct}% / ${a.latePct}% / ${a.missingPct}%${a.groupWork ? ' (group)' : ''}`));
  L.push('', `QUESTIONS: ${r.questions.total} asked · median reply ${r.questions.medianHours ?? 'n/a'} h · ${r.questions.within24hPct}% within 24 h · ${r.questions.unanswered} waiting`);
  L.push(`  A topic counts as recurring when ${r.recurringAt}+ different students raised it.`);
  r.questions.topics.forEach((t) => L.push(`  [${t.status.toUpperCase()}] ${t.label}: ${t.students} students, ${t.questions} questions`));
  L.push('', `ACCESS: Data Saver ${r.access.dataSaverPct}% · Reduce motion ${r.access.reducedMotionPct}% · finished setup ${r.access.onboardedPct}% · inactive 7+ days ${r.access.inactive7dPct}%`);
  L.push(`ANSWER LIBRARY: ${r.library.entries} answers · used ${r.library.used}× · marked wrong ${r.library.dismissed}× · retired ${r.library.retired}`);
  L.push(`LIVE SESSIONS: ${r.live.held} held · ${r.live.withRecording} recorded · ${r.live.upcoming} upcoming`);
  return L.join('\n');
}

function Report({ cohortId }: { cohortId: string }) {
  const toast = useToast();
  const data = useAcademy(() => desk.report(cohortId), [cohortId]);
  const copy = async () => { if (!data.data) return; try { await navigator.clipboard.writeText(reportText(data.data)); toast('Report copied. Paste it into an email or WhatsApp.'); } catch { toast('Couldn’t copy. Use Print instead.', 'error'); } };
  return (
    <>
      <PageTitle eyebrow="Cohort report" title="What worked, and what to improve" intro="A summary of this cohort to review after it ends, and to share with whoever maintains the academy. A topic is only flagged as a pattern when several different students raised it, so one-off cases don’t drive changes."
        actions={<div className="flex gap-2 print:hidden"><button className="btn btn-outline press" onClick={copy}><Copy className="h-4 w-4" /> Copy as text</button><button className="btn btn-primary press" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print or save PDF</button></div>} />
      <Async state={data} rows={6}>
        {(r) => (
          <div className="space-y-6" data-testid="report">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Active students" value={String(r.students)} />
              <Stat label="Questions asked" value={String(r.questions.total)} />
              <Stat label="Median reply time" value={r.questions.medianHours === null ? '—' : `${r.questions.medianHours} h`} hint={`${r.questions.within24hPct}% answered within a day`} />
              <Stat label="Waiting for a reply" value={String(r.questions.unanswered)} tone={r.questions.unanswered ? 'warn' : 'ok'} />
            </div>

            <Card className="p-5">
              <SectionHeading>What students asked about</SectionHeading>
              <p className="-mt-2 mb-4 text-sm text-stone">Recurring means {r.recurringAt} or more different students raised it. Worth a change to a lesson, the FAQ or the site. “Watch” means two students did.</p>
              {r.questions.topics.length ? (
                <ul className="space-y-3">
                  {r.questions.topics.map((t) => (
                    <li key={t.key} className="rounded-md border border-line p-3">
                      <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{t.label}</span>{t.status === 'recurring' ? <Pill tone="danger"><AlertTriangle className="h-3 w-3" /> Recurring</Pill> : t.status === 'watch' ? <Pill tone="warn"><Eye className="h-3 w-3" /> Watch</Pill> : <Pill>One-off</Pill>}<span className="ml-auto text-sm text-stone">{t.students} student{t.students === 1 ? '' : 's'} · {t.questions} question{t.questions === 1 ? '' : 's'}</span></div>
                      <ul className="mt-2 space-y-1 text-sm text-ink/80">{t.examples.map((e, i) => <li key={i} className="line-clamp-1">“{e}”</li>)}</ul>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-stone">No questions yet.</p>}
            </Card>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card className="p-5">
                <SectionHeading>Lessons, week by week</SectionHeading>
                <p className="-mt-2 mb-4 text-sm text-stone">Share of students who finished every lesson in the week.</p>
                <ul className="space-y-2.5">{r.weekly.map((w) => (
                  <li key={w.index} className="grid grid-cols-[4.5rem_1fr_3rem] items-center gap-3 text-sm"><span className="text-stone">Week {w.index}{w.current && <span className="block text-[0.68rem] leading-none">in progress</span>}</span><ProgressBar value={w.finishedPct} max={100} label={`Week ${w.index}`} /><span className="text-right tabular-nums">{w.finishedPct}%</span></li>
                ))}</ul>
                {r.dropOff && <p className="mt-4 flex items-center gap-2 text-sm text-warn"><TrendingDown className="h-4 w-4" /> The biggest drop came in week {r.dropOff.index}: {r.dropOff.title}.</p>}
                {r.leastFinished.length > 0 && <p className="mt-2 text-sm text-stone">Started but least often finished: {r.leastFinished.map((l) => `${l.title} (${l.completedPct}%)`).join(', ')}.</p>}
                {r.mostEngaging.length > 0 && <p className="mt-2 text-sm text-stone">Most notes and bookmarks: {r.mostEngaging.map((l) => l.title).join(', ')}.</p>}
              </Card>
              <Card className="p-5">
                <SectionHeading>Assignments</SectionHeading>
                <ul className="space-y-3">{r.assignments.filter((a) => !a.notDueYet).map((a) => (
                  <li key={a.title} className="text-sm">
                    <p className="flex items-center justify-between gap-2"><span className="truncate font-medium">{a.title}</span>{a.groupWork && <Pill>Group</Pill>}</p>
                    <div className="mt-1 flex h-2.5 overflow-hidden rounded-full bg-ink/5" role="img" aria-label={`${a.onTimePct}% on time, ${a.latePct}% late, ${a.missingPct}% missing`}>
                      <span className="bg-success" style={{ width: `${a.onTimePct}%` }} /><span className="bg-copper" style={{ width: `${a.latePct}%` }} /><span className="bg-danger/70" style={{ width: `${a.missingPct}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-stone">{a.onTimePct}% on time · {a.latePct}% late · {a.missingPct}% missing</p>
                  </li>
                ))}</ul>
                {r.assignments.some((a) => a.notDueYet) && <p className="mt-4 text-sm text-stone">{r.assignments.filter((a) => a.notDueYet).length} more not due yet: {r.assignments.filter((a) => a.notDueYet).map((a) => a.title).join(', ')}.</p>}
                {!r.assignments.some((a) => !a.notDueYet) && <p className="text-sm text-stone">No deadlines have passed yet.</p>}
              </Card>
              <Card className="p-5">
                <SectionHeading>How students took the course in</SectionHeading>
                <dl className="grid grid-cols-2 gap-4 text-sm">
                  <div><dt className="text-stone">Used Data Saver</dt><dd className="font-serif text-2xl">{r.access.dataSaverPct}%</dd></div>
                  <div><dt className="text-stone">Reduced motion</dt><dd className="font-serif text-2xl">{r.access.reducedMotionPct}%</dd></div>
                  <div><dt className="text-stone">Finished setup</dt><dd className="font-serif text-2xl">{r.access.onboardedPct}%</dd></div>
                  <div><dt className="text-stone">Inactive 7+ days</dt><dd className="font-serif text-2xl">{r.access.inactive7dPct}%</dd></div>
                </dl>
                <p className="mt-3 text-xs text-stone">A high Data Saver share means audio versions and short videos matter for this class.</p>
              </Card>
              <Card className="p-5">
                <SectionHeading>Support and live classes</SectionHeading>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-accent" /> Answer library: {r.library.entries} answers, used {r.library.used} times, marked wrong {r.library.dismissed} times{r.library.retired ? `, ${r.library.retired} retired` : ''}.</li>
                  <li className="flex items-center gap-2"><MessagesSquare className="h-4 w-4 text-accent" /> Community: {r.questions.threads} discussions, {r.questions.threadsAnsweredPct}% with a staff reply.</li>
                  <li className="flex items-center gap-2"><Video className="h-4 w-4 text-accent" /> Live sessions: {r.live.held} held, {r.live.withRecording} recorded, {r.live.upcoming} coming up.</li>
                </ul>
                <Link to="/desk/answers" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent-strong underline underline-offset-2"><BookOpenCheck className="h-4 w-4" /> Open the answer library</Link>
              </Card>
            </div>
            <p className="text-xs text-stone">Generated {formatWhen(r.generatedAt)}. Figures are for students active in this cohort.</p>
          </div>
        )}
      </Async>
    </>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'ok' | 'warn' }) {
  return (
    <Card className="p-4">
      <p className="text-sm text-stone">{label}</p>
      <p className={`mt-1 font-serif text-3xl tabular-nums ${tone === 'warn' ? 'text-warn' : ''}`}>{value}{tone === 'ok' && <CheckCircle2 className="ml-2 inline h-5 w-5 text-success" />}</p>
      {hint && <p className="text-xs text-stone">{hint}</p>}
    </Card>
  );
}

