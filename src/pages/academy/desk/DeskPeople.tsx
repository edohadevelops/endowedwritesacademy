import { useMemo, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Search, UserPlus, ArrowLeft, ClipboardCheck, Plus, Pencil, Trash2, ExternalLink, FileUp, Megaphone, Pin, PinOff, EyeOff, Eye, CheckCircle2, PenLine,
  MessagesSquare, Users, ChevronLeft, ChevronRight, Lock, Download, BellRing,
} from 'lucide-react';
import { desk, media } from '@/features/academy/api';
import { useAcademy, useAcademySession, Async, PageTitle, Card, Empty, Pill, Field, Spinner, SectionHeading, ProgressBar, Avatar, When } from '@/features/academy/ui';
import { formatWhen, relative, money } from '@/features/academy/rules';
import { RichText } from '@/features/academy/RichText';
import { sanitizeLessonHtml } from '@/features/academy/html';
import { AppError, userMessage } from '@/lib/data/errors';
import { useToast } from '@/components/ui/Toast';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { PageTour } from '@/features/onboarding/PageTour';
import { Toggle } from '../learn/LearnPages';
import { ChatThread } from '../learn/WorkPages';
import { NeedCohort } from './DeskTeach';
import { useDeskCohort } from './DeskLayout';
import type { Assignment, SubmissionStatus } from '@/features/academy/types';

const SUB_LABEL: Record<SubmissionStatus, { label: string; tone: 'accent' | 'warn' | 'success' }> = {
  submitted: { label: 'Waiting for review', tone: 'accent' }, needs_revision: { label: 'Revision asked', tone: 'warn' }, complete: { label: 'Complete', tone: 'success' },
};

function csvDownload(name: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const blob = new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------------------------------------------------------------- Students
export function DeskStudents() {
  return <NeedCohort>{(id) => <Students cohortId={id} />}</NeedCohort>;
}

function Students({ cohortId }: { cohortId: string }) {
  const { perms } = useAcademySession();
  const list = useAcademy(() => desk.students(cohortId), [cohortId]);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'attention' | 'removed'>('all');
  const [adding, setAdding] = useState(false);
  const rows = useMemo(() => (list.data ?? []).filter((r) => (filter === 'all' ? r.enrolment?.status !== 'revoked' : filter === 'attention' ? r.needsAttention : r.enrolment?.status === 'revoked') && (!q || `${r.person.name} ${r.person.email}`.toLowerCase().includes(q.toLowerCase()))), [list.data, q, filter]);
  return (
    <>
      <PageTitle eyebrow="Students" title="Your class" intro="See how each student is doing, add people who paid you directly, and remove access when needed."
        actions={<div className="flex gap-2">{list.data && <button className="btn btn-outline press" onClick={() => csvDownload('students.csv', [['Name', 'Email', 'Status', 'Lessons done', 'Lessons total', 'Handed in', 'Overdue', 'Last active'], ...list.data!.map((r) => [r.person.name, r.person.email, r.enrolment?.status ?? '', r.completed, r.total, r.handedIn, r.overdue, r.lastActive ?? ''])])}><Download className="h-4 w-4" /> Export</button>}{perms?.enrol && <button className="btn btn-primary press" onClick={() => setAdding(true)} data-tour="add-student"><UserPlus className="h-4 w-4" /> Add a student</button>}</div>} />
      <PageTour id="desk-students" />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[14rem] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone" /><input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or email" aria-label="Search students" /></div>
        <div className="inline-flex rounded-md border border-line bg-paper p-0.5" role="tablist" aria-label="Filter students">
          {([['all', 'Active'], ['attention', 'Needs a check-in'], ['removed', 'Removed']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className={`press rounded px-3 py-1.5 text-sm ${filter === k ? 'bg-accent text-white' : 'hover:bg-ink/5'}`}>{l}</button>)}
        </div>
      </div>
      <Async state={list} rows={6}>
        {() => rows.length ? (
          <Card className="overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="hidden border-b border-line bg-ivory/60 text-xs uppercase tracking-wider text-stone md:table-header-group"><tr><th className="px-4 py-3 font-semibold">Student</th><th className="px-4 py-3 font-semibold">Lessons</th><th className="px-4 py-3 font-semibold">Work</th><th className="px-4 py-3 font-semibold">Last active</th></tr></thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.person.id} className="block hover:bg-ink/[0.02] md:table-row">
                    <td className="block px-4 pt-3 md:table-cell md:py-3"><Link to={`/desk/students/${r.person.id}`} className="flex items-center gap-3"><Avatar name={r.person.name} /><span className="min-w-0"><span className="block truncate font-medium hover:text-accent-strong">{r.person.name}</span><span className="block truncate text-xs text-stone">{r.person.email}</span></span>{r.needsAttention && <Pill tone="warn" className="ml-auto md:ml-2">Check in</Pill>}{r.enrolment?.status === 'revoked' && <Pill tone="danger">Removed</Pill>}{r.enrolment?.status === 'pending_payment' && <Pill tone="warn">Not paid</Pill>}</Link></td>
                    <td className="block px-4 py-1 md:table-cell md:py-3"><ProgressBar value={r.completed} max={r.total || 1} label={`${r.person.name} lessons`} className="max-w-[9rem]" /><span className="text-xs text-stone">{r.completed} of {r.total}</span></td>
                    <td className="inline-block px-4 py-1 md:table-cell md:py-3">{r.handedIn} handed in{r.overdue ? <span className="text-danger"> · {r.overdue} overdue</span> : ''}</td>
                    <td className="inline-block px-4 pb-3 text-stone md:table-cell md:py-3">{r.lastActive ? relative(r.lastActive) : 'Not started'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        ) : <Empty icon={Users} title={q ? 'No one matches' : filter === 'removed' ? 'No one has been removed' : filter === 'attention' ? 'Everyone is keeping up' : 'No students in this cohort yet'} />}
      </Async>
      {adding && <ManualEnrol cohortId={cohortId} onClose={() => setAdding(false)} />}
    </>
  );
}

function ManualEnrol({ cohortId, onClose }: { cohortId: string; onClose: () => void }) {
  const toast = useToast();
  const { cohorts } = useDeskCohort();
  const [f, setF] = useState({ name: '', email: '', cohortId, note: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErrors({});
    try { await desk.enrolManually(f); toast(`${f.name} added`); onClose(); }
    catch (err) { if (err instanceof AppError && err.fields) setErrors(err.fields); else toast(userMessage(err), 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Add a student">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-stone">For someone who paid you directly, for example by bank transfer. They’ll sign in with this email and set a password using “Forgot password”.</p>
        <Field label="Full name" id="m-name" error={errors.name}><input id="m-name" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
        <Field label="Email" id="m-email" error={errors.email}><input id="m-email" type="email" className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Cohort" id="m-cohort"><select id="m-cohort" className="input" value={f.cohortId} onChange={(e) => setF({ ...f, cohortId: e.target.value })}>{cohorts.map(({ cohort: c }) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="How they paid" id="m-note" error={errors.note} hint="Kept in the record. For example “Bank transfer ₦25,000, 3 Jan”."><input id="m-note" className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary press" disabled={busy}>{busy && <Spinner />} Add student</button></div>
      </form>
    </Modal>
  );
}

export function DeskStudent() {
  const { studentId = '' } = useParams();
  const { perms } = useAcademySession();
  const toast = useToast();
  const data = useAcademy(() => desk.student(studentId), [studentId]);
  const [access, setAccess] = useState<{ id: string; active: boolean } | null>(null);
  const [reason, setReason] = useState('');
  const apply = async () => {
    try { await desk.setAccess(access!.id, access!.active, reason); toast(access!.active ? 'Access restored' : 'Access removed'); setAccess(null); setReason(''); } catch (e) { toast(userMessage(e), 'error'); }
  };
  return (
    <>
      <Link to="/desk/students" className="mb-4 inline-flex items-center gap-1 text-sm text-stone hover:text-ink"><ArrowLeft className="h-4 w-4" /> Students</Link>
      <Async state={data}>
        {(d) => (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="space-y-6">
              <div className="flex items-center gap-4"><Avatar name={d.person.name} size="h-16 w-16" /><div><h1 className="font-serif text-3xl font-medium">{d.person.name}</h1><p className="text-stone">{d.person.email}</p></div></div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Card className="p-4"><p className="text-xs text-stone">Lessons</p><p className="font-serif text-2xl">{d.row.completed}<span className="text-base text-stone"> / {d.row.total}</span></p></Card>
                <Card className="p-4"><p className="text-xs text-stone">Handed in</p><p className="font-serif text-2xl">{d.row.handedIn}{d.row.overdue ? <span className="text-base text-danger"> · {d.row.overdue} overdue</span> : ''}</p></Card>
                <Card className="p-4"><p className="text-xs text-stone">Last active</p><p className="font-serif text-2xl">{d.row.lastActive ? relative(d.row.lastActive) : '—'}</p></Card>
              </div>
              <Card className="p-5">
                <SectionHeading>Submissions</SectionHeading>
                {d.submissions.length ? <ul className="divide-y divide-line">{d.submissions.map(({ submission: s, assignment: a }) => (
                  <li key={s.id}><Link to={`/desk/review/${a.id}?s=${d.person.id}`} className="flex items-center gap-3 py-2.5 hover:text-accent-strong"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.title}</span><span className="text-xs text-stone">Version {s.version} · {formatWhen(s.submittedAt)}</span></span><Pill tone={SUB_LABEL[s.status].tone}>{SUB_LABEL[s.status].label}</Pill></Link></li>
                ))}</ul> : <p className="text-sm text-stone">Nothing handed in yet.</p>}
              </Card>
              {d.person.goals.length > 0 && <Card className="p-5"><SectionHeading>Their goals</SectionHeading><ul className="flex flex-wrap gap-2">{d.person.goals.map((g) => <Pill key={g} tone="accent">{g}</Pill>)}</ul></Card>}
            </div>
            <aside className="space-y-4">
              <Card className="p-5">
                <SectionHeading>Enrolments</SectionHeading>
                <ul className="space-y-3">
                  {d.enrolments.map(({ enrolment: e, cohort, enrolledBy }) => (
                    <li key={e.id} className="rounded-md border border-line p-3 text-sm">
                      <div className="flex items-center justify-between gap-2"><span className="font-medium">{cohort.name}</span><Pill tone={e.status === 'active' ? 'success' : e.status === 'revoked' ? 'danger' : 'warn'}>{e.status === 'active' ? 'Active' : e.status === 'revoked' ? 'Removed' : 'Not paid'}</Pill></div>
                      <p className="mt-1 text-xs text-stone">{e.source === 'manual' ? `Added by ${enrolledBy ?? 'staff'}` : 'Paid online'} · {formatWhen(e.createdAt, false)}</p>
                      {e.note && <p className="mt-1 text-xs text-stone">{e.note}</p>}
                      {perms?.enrol && e.status !== 'pending_payment' && <button className={`btn btn-sm mt-2 ${e.status === 'active' ? 'btn-ghost text-danger' : 'btn-outline'}`} onClick={() => setAccess({ id: e.id, active: e.status !== 'active' })}>{e.status === 'active' ? 'Remove access' : 'Restore access'}</button>}
                    </li>
                  ))}
                </ul>
              </Card>
              {perms?.payments && d.payments.length > 0 && <Card className="p-5"><SectionHeading>Payments</SectionHeading><ul className="space-y-2 text-sm">{d.payments.map((p) => <li key={p.id} className="flex justify-between gap-2"><span>{money(p.amount, p.currency)} · {p.reference}</span><Pill tone={p.status === 'success' ? 'success' : p.status === 'pending' ? 'warn' : 'danger'}>{p.status}</Pill></li>)}</ul></Card>}
              {perms?.message && d.enrolments[0] && <Link to={`/desk/messages?c=dm:${d.enrolments[0].cohort.id}:${d.person.id}`} className="btn btn-outline w-full">Send a message</Link>}
            </aside>
          </div>
        )}
      </Async>
      <Modal open={!!access} onClose={() => setAccess(null)} title={access?.active ? 'Restore access?' : 'Remove access?'}>
        <div className="space-y-4">
          <p className="text-sm text-stone">{access?.active ? 'They’ll be able to open lessons again straight away.' : 'They won’t be able to open lessons or messages. Their work stays in the records and you can restore access later.'}</p>
          <Field label={access?.active ? 'Note (optional)' : 'Reason'} id="acc-reason"><input id="acc-reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={access?.active ? '' : 'For example “Refunded on request”'} /></Field>
          <div className="flex justify-end gap-2"><button className="btn btn-ghost" onClick={() => setAccess(null)}>Cancel</button><button className={`btn ${access?.active ? 'btn-primary' : 'bg-danger text-white'}`} onClick={apply} disabled={!access?.active && !reason.trim()}>{access?.active ? 'Restore' : 'Remove access'}</button></div>
        </div>
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------- Assignments + review
export function DeskAssignments() {
  return <NeedCohort>{(id) => <Assignments cohortId={id} />}</NeedCohort>;
}

function Assignments({ cohortId }: { cohortId: string }) {
  const { perms } = useAcademySession();
  const list = useAcademy(() => desk.assignments(cohortId), [cohortId]);
  const [editing, setEditing] = useState<Assignment | 'new' | null>(null);
  return (
    <>
      <PageTitle eyebrow="Assignments" title="Work and feedback" intro="Open an assignment to read what students handed in and leave feedback." actions={perms?.lessons && <button className="btn btn-primary press" onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> New assignment</button>} />
      <PageTour id="desk-review" />
      <Async state={list} empty={(l) => (l.length ? null : <Empty icon={ClipboardCheck} title="No assignments yet" />)}>
        {(items) => (
          <ul className="space-y-3 motion-stagger">
            {items.map(({ assignment: a, week, handedIn, toReview, complete, students }) => (
              <Card as="li" key={a.id} className="flex flex-wrap items-center gap-4 p-4">
                <Link to={`/desk/review/${a.id}`} className="min-w-0 flex-1"><span className="block font-medium hover:text-accent-strong">{a.title}</span><span className="text-xs text-stone">{week ? `Week ${week.index} · ` : ''}Due {formatWhen(a.dueAt)}</span></Link>
                <div className="flex items-center gap-4 text-sm">
                  <span><span className="font-serif text-xl tabular-nums">{handedIn}</span><span className="text-stone">/{students} in</span></span>
                  {toReview > 0 ? <Pill tone="accent">{toReview} to review</Pill> : handedIn > 0 ? <Pill tone="success">{complete} complete</Pill> : null}
                  {perms?.lessons && <button className="rounded p-1.5 text-stone hover:bg-ink/5 hover:text-ink" onClick={() => setEditing(a)} aria-label={`Edit ${a.title}`}><Pencil className="h-4 w-4" /></button>}
                </div>
              </Card>
            ))}
          </ul>
        )}
      </Async>
      {editing && <AssignmentForm cohortId={cohortId} a={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function AssignmentForm({ cohortId, a, onClose }: { cohortId: string; a: Assignment | null; onClose: () => void }) {
  const toast = useToast();
  const weeks = useAcademy(() => desk.curriculum(cohortId).then((c) => c.weeks.map((w) => w.week)), [cohortId]);
  const toLocal = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const [f, setF] = useState({ title: a?.title ?? '', weekId: a?.weekId ?? '', instructionsHtml: a?.instructionsHtml ?? '', dueAt: a ? toLocal(a.dueAt) : '', acceptFile: a?.acceptFile ?? true, acceptLink: a?.acceptLink ?? true, acceptText: a?.acceptText ?? true, shareWithClass: a?.shareWithClass ?? false, allowResubmit: a?.allowResubmit ?? true, requiredForCertificate: a?.requiredForCertificate ?? true, groupWork: a?.groupWork ?? false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErrors({});
    try { await desk.saveAssignment({ ...f, id: a?.id, cohortId, weekId: f.weekId || null, dueAt: f.dueAt ? new Date(f.dueAt).toISOString() : '' }); toast('Assignment saved'); onClose(); }
    catch (err) { if (err instanceof AppError && err.fields) setErrors(err.fields); else toast(userMessage(err), 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={a ? 'Edit assignment' : 'New assignment'} size="xl">
      <form onSubmit={save} className="space-y-4" noValidate>
        <Field label="Title" id="a-title" error={errors.title}><input id="a-title" className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Week" id="a-week"><select id="a-week" className="input" value={f.weekId} onChange={(e) => setF({ ...f, weekId: e.target.value })}><option value="">Whole course</option>{weeks.data?.map((w) => <option key={w.id} value={w.id}>Week {w.index}: {w.title}</option>)}</select></Field>
          <Field label="Due" id="a-due" error={errors.dueAt} hint="Shown in each student’s own time zone."><input id="a-due" type="datetime-local" className="input" value={f.dueAt} onChange={(e) => setF({ ...f, dueAt: e.target.value })} /></Field>
        </div>
        <div><p className="field-label">Instructions</p><RichText id="a-instr" label="Instructions" value={f.instructionsHtml} onChange={(v) => setF({ ...f, instructionsHtml: v })} /></div>
        <fieldset><legend className="field-label">How students can hand in</legend>{errors.accept && <p className="field-error" role="alert">{errors.accept}</p>}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Toggle on={f.acceptLink} onChange={(v) => setF({ ...f, acceptLink: v })} label="Google Docs link" />
            <Toggle on={f.acceptFile} onChange={(v) => setF({ ...f, acceptFile: v })} label="File upload" />
            <Toggle on={f.acceptText} onChange={(v) => setF({ ...f, acceptText: v })} label="Typed answer" />
          </div>
        </fieldset>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Toggle on={f.shareWithClass} onChange={(v) => setF({ ...f, shareWithClass: v })} label="Share with the class" description="Classmates can read each other’s work (never your feedback)." />
          <Toggle on={f.allowResubmit} onChange={(v) => setF({ ...f, allowResubmit: v })} label="Allow new versions" />
          <Toggle on={f.requiredForCertificate} onChange={(v) => setF({ ...f, requiredForCertificate: v })} label="Needed for certificate" />
        </div>
        <Toggle on={f.groupWork} onChange={(v) => setF({ ...f, groupWork: v })} label="Group work" description="Students work in groups you choose. Each group gets its own chat, and one hand-in counts for the whole group." />
        <div className="flex items-center justify-end gap-2">{a && <button type="button" className="btn btn-ghost mr-auto text-danger" onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" /> Delete</button>}<button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary press" disabled={busy}>{busy && <Spinner />} Save</button></div>
      </form>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} danger title="Delete this assignment?" body="Only possible before anyone hands it in." confirmLabel="Delete" onConfirm={async () => { try { await desk.deleteAssignment(a!.id); toast('Deleted'); onClose(); } catch (e) { setConfirm(false); toast(userMessage(e), 'error'); } }} />
    </Modal>
  );
}

export function DeskReview() {
  const { assignmentId = '' } = useParams();
  const { perms } = useAcademySession();
  const [reminding, setReminding] = useState<{ id: string; name: string }[] | null>(null);
  const [params, setParams] = useSearchParams();
  const data = useAcademy(() => desk.review(assignmentId), [assignmentId]);
  const rows = data.data?.rows ?? [];
  const selectedId = params.get('s') ?? rows.find((r) => r.latest?.status === 'submitted')?.student.id ?? rows.find((r) => r.latest)?.student.id ?? rows[0]?.student.id ?? null;
  const idx = rows.findIndex((r) => r.student.id === selectedId);
  const row = rows[idx];
  const go = (i: number) => rows[i] && setParams({ s: rows[i].student.id });
  return (
    <>
      <Link to="/desk/review" className="mb-4 inline-flex items-center gap-1 text-sm text-stone hover:text-ink"><ArrowLeft className="h-4 w-4" /> Assignments</Link>
      <PageTour id="desk-review-work" />
      <Async state={data}>
        {(d) => (
          <>
            <h1 className="font-serif text-3xl font-medium">{d.assignment.title}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="text-sm text-stone">Due {formatWhen(d.assignment.dueAt)} · {rows.filter((r) => r.latest).length} of {rows.length} handed in</p>
              {perms?.message && rows.some((r) => !r.latest) && <button className="btn btn-outline btn-sm press" onClick={() => setReminding(rows.filter((r) => !r.latest).map((r) => r.student))} data-tour="remind-all"><BellRing className="h-4 w-4" /> Remind {rows.filter((r) => !r.latest).length} who haven’t handed in</button>}
            </div>
            {d.assignment.groupWork && <GroupsPanel assignmentId={d.assignment.id} groups={d.groups} rows={rows} />}
            <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
              <nav aria-label="Students" className="lg:sticky lg:top-20 lg:self-start">
                <ul className="scrollbar-none flex gap-2 overflow-x-auto lg:block lg:max-h-[70vh] lg:space-y-1 lg:overflow-y-auto">
                  {rows.map((r) => (
                    <li key={r.student.id} className="shrink-0">
                      <button onClick={() => setParams({ s: r.student.id })} aria-current={r.student.id === selectedId} className={`flex w-full items-center gap-2 rounded-md border px-3 py-2 text-left text-sm ${r.student.id === selectedId ? 'border-accent bg-accent/[0.06]' : 'border-transparent hover:bg-ink/[0.04]'}`}>
                        <Avatar name={r.student.name} size="h-7 w-7" />
                        <span className="min-w-0 flex-1 truncate">{r.student.name}</span>
                        {r.latest ? <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${r.latest.status === 'submitted' ? 'bg-accent' : r.latest.status === 'complete' ? 'bg-success' : 'bg-warn'}`} aria-label={SUB_LABEL[r.latest.status].label} /> : <span className="text-xs text-stone">—</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </nav>
              {row ? <ReviewPane key={row.latest?.id ?? row.student.id} row={row} dueAt={d.assignment.dueAt} onRemind={perms?.message ? () => setReminding([row.student]) : undefined} onPrev={idx > 0 ? () => go(idx - 1) : undefined} onNext={idx < rows.length - 1 ? () => go(idx + 1) : undefined} /> : <Empty title="No one has handed this in yet" />}
            </div>
          </>
        )}
      </Async>
      {reminding && data.data && <RemindDialog assignment={data.data.assignment} students={reminding} onClose={() => setReminding(null)} />}
    </>
  );
}

const REMINDER = 'Hi {name}, I noticed you haven’t handed in “{assignment}” yet. It was due {due}. Is everything okay? If you need more time or any help, just reply here and let me know.';

function RemindDialog({ assignment, students, onClose }: { assignment: Assignment; students: { id: string; name: string }[]; onClose: () => void }) {
  const toast = useToast();
  const [text, setText] = useState(REMINDER);
  const [busy, setBusy] = useState(false);
  const first = students[0]?.name.split(' ')[0] ?? 'there';
  const preview = text.replaceAll('{name}', first).replaceAll('{assignment}', assignment.title).replaceAll('{due}', formatWhen(assignment.dueAt));
  const send = async () => {
    setBusy(true);
    try { const n = await desk.remind(assignment.id, students.map((x) => x.id), text); toast(`Reminder sent to ${n === 1 ? students[0].name : `${n} students`}`); onClose(); }
    catch (e) { toast(userMessage(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={students.length === 1 ? `Remind ${students[0].name}` : `Remind ${students.length} students`}>
      <div className="space-y-4">
        <p className="text-sm text-stone">Sent as a private message from you{students.length > 1 ? ', one to each student' : ''}, with a notification. They can reply straight back.</p>
        {students.length > 1 && <p className="text-sm"><span className="text-stone">To: </span>{students.map((x) => x.name).join(', ')}</p>}
        <Field label="Message" id="remind-text" hint="{name}, {assignment} and {due} are filled in for each student."><textarea id="remind-text" className="input min-h-32" value={text} onChange={(e) => setText(e.target.value)} /></Field>
        <div className="rounded-md border border-line bg-ivory/60 p-3 text-sm"><p className="text-xs font-semibold uppercase tracking-wider text-stone">Preview for {first}</p><p className="mt-1 whitespace-pre-line">{preview}</p></div>
        <div className="flex justify-end gap-2"><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary press" onClick={send} disabled={busy || !text.trim()}>{busy ? <Spinner /> : <BellRing className="h-4 w-4" />} Send reminder{students.length > 1 ? 's' : ''}</button></div>
      </div>
    </Modal>
  );
}

type ReviewData = Awaited<ReturnType<typeof desk.review>>;
function GroupsPanel({ assignmentId, groups, rows }: { assignmentId: string; groups: ReviewData['groups']; rows: ReviewData['rows'] }) {
  const { perms } = useAcademySession();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [size, setSize] = useState(3);
  const [busy, setBusy] = useState(false);
  const name = (id: string) => rows.find((r) => r.student.id === id)?.student.name ?? 'Student';
  const unplaced = rows.filter((r) => !r.group).length;
  const auto = async () => { setBusy(true); try { await desk.autoGroups(assignmentId, size); toast('Groups made. Each group has its own chat now.'); } catch (e) { toast(userMessage(e), 'error'); } finally { setBusy(false); } };
  return (
    <Card className="mt-5 p-5" data-tour="groups">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-serif text-xl"><Users className="h-5 w-5 text-accent" /> Groups</p>
        {perms?.lessons && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-stone" htmlFor="g-size">Groups of<select id="g-size" className="input w-auto py-1.5 text-sm" value={size} onChange={(e) => setSize(Number(e.target.value))}>{[2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}</select></label>
            <button className="btn btn-outline btn-sm press" onClick={auto} disabled={busy}>{busy && <Spinner />} {groups.length ? 'Shuffle into new groups' : 'Make groups for me'}</button>
            <button className="btn btn-primary btn-sm press" onClick={() => setEditing(true)}>{groups.length ? 'Edit groups' : 'Choose groups myself'}</button>
          </div>
        )}
      </div>
      {groups.length ? (
        <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((g) => (
            <li key={g.id} className="rounded-md border border-line p-3">
              <p className="font-medium">{g.name}</p>
              <p className="mt-1 text-sm text-stone">{g.memberIds.map(name).join(', ')}</p>
              <Link to={`/desk/messages?c=${encodeURIComponent(g.channel)}`} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-accent-strong underline underline-offset-2"><MessagesSquare className="h-4 w-4" /> Group chat</Link>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm text-stone">No groups yet. Students can’t hand in group work until they’re in a group.</p>}
      {groups.length > 0 && unplaced > 0 && <p className="mt-3 text-sm text-warn">{unplaced} student{unplaced === 1 ? ' isn’t' : 's aren’t'} in a group yet.</p>}
      {editing && <GroupEditor assignmentId={assignmentId} groups={groups} rows={rows} onClose={() => setEditing(false)} />}
    </Card>
  );
}

function GroupEditor({ assignmentId, groups, rows, onClose }: { assignmentId: string; groups: ReviewData['groups']; rows: ReviewData['rows']; onClose: () => void }) {
  const toast = useToast();
  const [list, setList] = useState(() => (groups.length ? groups.map((g) => ({ id: g.id as string | undefined, name: g.name })) : [{ id: undefined, name: 'Group A' }, { id: undefined, name: 'Group B' }]));
  const [pick, setPick] = useState<Record<string, number>>(() => Object.fromEntries(rows.map((r) => [r.student.id, groups.findIndex((g) => g.memberIds.includes(r.student.id))])));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await desk.saveGroups(assignmentId, list.map((g, i) => ({ id: g.id, name: g.name, memberIds: rows.filter((r) => pick[r.student.id] === i).map((r) => r.student.id) }))); toast('Groups saved'); onClose(); }
    catch (e) { toast(userMessage(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Choose groups" size="lg">
      <div className="space-y-5">
        <div>
          <p className="field-label">Group names</p>
          <ul className="space-y-2">{list.map((g, i) => (
            <li key={i} className="flex gap-2"><input className="input" value={g.name} onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} aria-label={`Group ${i + 1} name`} />{list.length > 1 && <button className="btn btn-ghost btn-sm text-danger" onClick={() => { setList(list.filter((_, j) => j !== i)); setPick(Object.fromEntries(Object.entries(pick).map(([k, v]) => [k, v === i ? -1 : v > i ? v - 1 : v]))); }} aria-label={`Remove ${g.name}`}><Trash2 className="h-4 w-4" /></button>}</li>
          ))}</ul>
          <button className="btn btn-ghost btn-sm mt-2" onClick={() => setList([...list, { id: undefined, name: `Group ${String.fromCharCode(65 + list.length)}` }])}><Plus className="h-4 w-4" /> Add a group</button>
        </div>
        <div>
          <p className="field-label">Who’s in which group</p>
          <ul className="divide-y divide-line rounded-md border border-line">{rows.map((r) => (
            <li key={r.student.id} className="flex items-center gap-3 px-3 py-2">
              <Avatar name={r.student.name} size="h-7 w-7" /><span className="min-w-0 flex-1 truncate text-sm">{r.student.name}</span>
              <label className="sr-only" htmlFor={`gp-${r.student.id}`}>Group for {r.student.name}</label>
              <select id={`gp-${r.student.id}`} className="input w-auto py-1.5 text-sm" value={pick[r.student.id] ?? -1} onChange={(e) => setPick({ ...pick, [r.student.id]: Number(e.target.value) })}>
                <option value={-1}>Not in a group</option>{list.map((g, i) => <option key={i} value={i}>{g.name || `Group ${i + 1}`}</option>)}
              </select>
            </li>
          ))}</ul>
        </div>
        <div className="flex justify-end gap-2"><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary press" onClick={save} disabled={busy}>{busy && <Spinner />} Save groups</button></div>
      </div>
    </Modal>
  );
}

type Row = Awaited<ReturnType<typeof desk.review>>['rows'][number];
function ReviewPane({ row, dueAt, onPrev, onNext, onRemind }: { row: Row; dueAt: string; onPrev?: () => void; onNext?: () => void; onRemind?: () => void }) {
  const { perms } = useAcademySession();
  const toast = useToast();
  const s = row.latest;
  const [html, setHtml] = useState(s?.feedback?.html ?? '');
  const [note, setNote] = useState(s?.staffNote ?? '');
  const [busy, setBusy] = useState<SubmissionStatus | null>(null);
  const fileUrl = useAcademy(() => media.url(s?.fileMediaId), [s?.fileMediaId]);
  const send = async (status: SubmissionStatus) => {
    if (!s) return; setBusy(status);
    try { await desk.giveFeedback(s.id, { html, status, staffNote: note }); toast(status === 'complete' ? 'Marked complete and sent' : status === 'needs_revision' ? 'Revision request sent' : 'Feedback saved'); onNext?.(); }
    catch (e) { toast(userMessage(e), 'error'); } finally { setBusy(null); }
  };
  return (
    <div className="min-w-0 space-y-4">
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-3"><Avatar name={row.student.name} /><span><span className="block font-medium">{row.student.name}</span><span className="text-xs text-stone">{row.group ? `${row.group.name} · ` : ''}{s ? `Version ${s.version} of ${row.versions} · ${formatWhen(s.submittedAt)}${row.group && row.handedInBy ? ` · handed in by ${row.handedInBy}` : ''}` : 'Not handed in'}</span></span></p>
          <div className="flex items-center gap-2">{s && s.submittedAt > dueAt && <Pill tone="warn">Late</Pill>}{s && <Pill tone={SUB_LABEL[s.status].tone}>{SUB_LABEL[s.status].label}</Pill>}<button className="btn btn-ghost btn-sm" onClick={onPrev} disabled={!onPrev} aria-label="Previous student"><ChevronLeft className="h-4 w-4" /></button><button className="btn btn-ghost btn-sm" onClick={onNext} disabled={!onNext} aria-label="Next student"><ChevronRight className="h-4 w-4" /></button></div>
        </div>
        {s ? (
          <div className="mt-4 space-y-3">
            {s.link && <a href={s.link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-md border border-line bg-ivory/60 p-3 text-accent-strong hover:border-accent/40"><ExternalLink className="h-4 w-4 shrink-0" /><span className="truncate">{s.link}</span></a>}
            {s.fileMediaId && (fileUrl.data ? <a href={fileUrl.data} target="_blank" rel="noopener" className="flex items-center gap-2 rounded-md border border-line bg-ivory/60 p-3 text-accent-strong hover:border-accent/40"><FileUp className="h-4 w-4" />{s.fileName ?? 'Open file'}</a> : <p className="text-sm text-stone">{s.fileName}</p>)}
            {s.text && <div className="max-h-96 overflow-y-auto whitespace-pre-line rounded-md border border-line bg-ivory/60 p-4 leading-relaxed">{s.text}</div>}
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed border-line p-4">
            <p className="text-sm text-stone">{new Date(dueAt) < new Date() ? 'Past the deadline and nothing handed in yet.' : 'Nothing handed in yet.'}</p>
            {onRemind && <button className="btn btn-outline btn-sm press" onClick={onRemind}><BellRing className="h-4 w-4" /> Send a reminder</button>}
          </div>
        )}
      </Card>
      {s && perms?.review && (
        <Card className="space-y-4 p-5" data-tour="feedback-box">
          <div><p className="field-label">Feedback for {row.student.name.split(' ')[0]}</p><RichText id="fb" label="Feedback" value={html} onChange={setHtml} placeholder="What worked, and one thing to try next" /></div>
          <Field label="Private staff note" id="fb-note" hint={<span className="inline-flex items-center gap-1"><Lock className="h-3 w-3" /> Only staff see this.</span>}><textarea id="fb-note" className="input min-h-16" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <div className="flex flex-wrap justify-end gap-2">
            <button className="btn btn-ghost" onClick={() => send('submitted')} disabled={!!busy}>{busy === 'submitted' && <Spinner />} Save without a decision</button>
            <button className="btn btn-outline" onClick={() => send('needs_revision')} disabled={!!busy || !html.trim()}>{busy === 'needs_revision' && <Spinner />} Ask for a revision</button>
            <button className="btn btn-primary press" onClick={() => send('complete')} disabled={!!busy}>{busy === 'complete' ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} Mark complete</button>
          </div>
        </Card>
      )}
      {s?.feedback && !perms?.review && <Card className="p-5"><p className="field-label">Feedback sent</p><div className="prose-lesson" dangerouslySetInnerHTML={{ __html: sanitizeLessonHtml(s.feedback.html) }} /></Card>}
    </div>
  );
}

// ---------------------------------------------------------------- Announcements
export function DeskAnnouncements() {
  return <NeedCohort>{(id) => <Announcements cohortId={id} />}</NeedCohort>;
}
function Announcements({ cohortId }: { cohortId: string }) {
  const toast = useToast();
  const list = useAcademy(() => desk.announcements(cohortId), [cohortId]);
  const [f, setF] = useState<{ id?: string; title: string; body: string; pinned: boolean }>({ title: '', body: '', pinned: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<string | null>(null);
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErrors({});
    try { await desk.saveAnnouncement({ ...f, cohortId }); toast(f.id ? 'Announcement updated' : 'Posted. Students have been notified.'); setF({ title: '', body: '', pinned: false }); }
    catch (err) { if (err instanceof AppError && err.fields) setErrors(err.fields); else toast(userMessage(err), 'error'); } finally { setBusy(false); }
  };
  return (
    <>
      <PageTitle eyebrow="Announcements" title="Tell the whole class" intro="Students see announcements on their home page and get a notification." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card className="h-fit p-5">
          <form onSubmit={save} className="space-y-4" noValidate>
            <p className="font-serif text-xl">{f.id ? 'Edit announcement' : 'New announcement'}</p>
            <Field label="Title" id="an-title" error={errors.title}><input id="an-title" className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
            <Field label="Message" id="an-body" error={errors.body}><textarea id="an-body" className="input min-h-32" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
            <Toggle on={f.pinned} onChange={(v) => setF({ ...f, pinned: v })} label="Pin to the top" />
            <div className="flex justify-end gap-2">{f.id && <button type="button" className="btn btn-ghost" onClick={() => setF({ title: '', body: '', pinned: false })}>Cancel</button>}<button className="btn btn-primary press" disabled={busy}>{busy ? <Spinner /> : <Megaphone className="h-4 w-4" />} {f.id ? 'Save' : 'Post'}</button></div>
          </form>
        </Card>
        <Async state={list} empty={(l) => (l.length ? null : <Empty icon={Megaphone} title="No announcements yet" />)}>
          {(items) => (
            <ul className="space-y-3">
              {items.map((a) => (
                <Card as="li" key={a.id} className="p-5">
                  <div className="flex items-start justify-between gap-3"><p className="font-medium">{a.pinned && <Pin className="mr-1 inline h-4 w-4 text-copper" />}{a.title}</p><div className="flex shrink-0"><button className="rounded p-1.5 text-stone hover:bg-ink/5" onClick={() => setF({ id: a.id, title: a.title, body: a.body, pinned: a.pinned })} aria-label="Edit"><Pencil className="h-4 w-4" /></button><button className="rounded p-1.5 text-stone hover:bg-danger/10 hover:text-danger" onClick={() => setDel(a.id)} aria-label="Delete"><Trash2 className="h-4 w-4" /></button></div></div>
                  <p className="mt-2 whitespace-pre-line text-sm">{a.body}</p>
                  <p className="mt-2 text-xs text-stone"><When at={a.createdAt} /></p>
                </Card>
              ))}
            </ul>
          )}
        </Async>
      </div>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger title="Delete this announcement?" body="Students will no longer see it." confirmLabel="Delete" onConfirm={async () => { await desk.deleteAnnouncement(del!); setDel(null); toast('Deleted'); }} />
    </>
  );
}

// ---------------------------------------------------------------- Prompts
export function DeskPrompts() {
  return <NeedCohort>{(id) => <Prompts cohortId={id} />}</NeedCohort>;
}
function Prompts({ cohortId }: { cohortId: string }) {
  const toast = useToast();
  const list = useAcademy(() => desk.prompts(cohortId), [cohortId]);
  const [f, setF] = useState<{ id?: string; weekIndex: number; text: string }>({ weekIndex: 1, text: '' });
  const save = async (e: FormEvent) => { e.preventDefault(); try { await desk.savePrompt({ ...f, cohortId }); toast('Prompt saved'); setF({ weekIndex: f.weekIndex, text: '' }); } catch (err) { toast(userMessage(err), 'error'); } };
  return (
    <>
      <PageTitle eyebrow="Writing Lab" title="Weekly writing prompts" intro="Each prompt appears in the Writing Lab from its week onwards." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <Card className="h-fit p-5">
          <form onSubmit={save} className="space-y-4">
            <Field label="Week" id="p-week"><select id="p-week" className="input" value={f.weekIndex} onChange={(e) => setF({ ...f, weekIndex: Number(e.target.value) })}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>Week {i + 1}</option>)}</select></Field>
            <Field label="Prompt" id="p-text"><textarea id="p-text" className="input min-h-28" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} placeholder="Write about a time when…" /></Field>
            <div className="flex justify-end gap-2">{f.id && <button type="button" className="btn btn-ghost" onClick={() => setF({ weekIndex: 1, text: '' })}>Cancel</button>}<button className="btn btn-primary press" disabled={f.text.trim().length < 5}><PenLine className="h-4 w-4" /> {f.id ? 'Save' : 'Add prompt'}</button></div>
          </form>
        </Card>
        <Async state={list} empty={(l) => (l.length ? null : <Empty icon={PenLine} title="No prompts yet" />)}>
          {(items) => (
            <ul className="space-y-2">
              {items.map((p) => (
                <Card as="li" key={p.id} className="flex items-start gap-3 p-4">
                  <Pill tone="gold">Week {p.weekIndex}</Pill>
                  <p className="flex-1 font-serif text-lg leading-snug">{p.text}</p>
                  <button className="rounded p-1.5 text-stone hover:bg-ink/5" onClick={() => setF({ id: p.id, weekIndex: p.weekIndex, text: p.text })} aria-label="Edit prompt"><Pencil className="h-4 w-4" /></button>
                  <button className="rounded p-1.5 text-stone hover:bg-danger/10 hover:text-danger" onClick={async () => { await desk.deletePrompt(p.id); toast('Prompt removed'); }} aria-label="Delete prompt"><Trash2 className="h-4 w-4" /></button>
                </Card>
              ))}
            </ul>
          )}
        </Async>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- Community moderation
export function DeskCommunity() {
  return <NeedCohort>{(id) => <Moderation cohortId={id} />}</NeedCohort>;
}
function Moderation({ cohortId }: { cohortId: string }) {
  const toast = useToast();
  const list = useAcademy(() => desk.moderation(cohortId), [cohortId]);
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const act = async (id: string, patch: Parameters<typeof desk.setThread>[1], msg: string) => { try { await desk.setThread(id, patch); toast(msg); } catch (e) { toast(userMessage(e), 'error'); } };
  return (
    <>
      <PageTitle eyebrow="Community" title="Class discussion" intro="Answer questions, pin useful threads, and hide anything that doesn’t belong." />
      <div className="mb-4 inline-flex rounded-md border border-line bg-paper p-0.5" role="tablist" aria-label="Filter">
        {([['open', 'Needs a reply'], ['all', 'Everything']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className={`press rounded px-3 py-1.5 text-sm ${filter === k ? 'bg-accent text-white' : 'hover:bg-ink/5'}`}>{l}</button>)}
      </div>
      <Async state={list}>
        {(items) => {
          const shown = items.filter((t) => filter === 'all' || (!t.answered && !t.thread.resolved && !t.thread.hidden));
          return shown.length ? (
            <ul className="space-y-2">
              {shown.map(({ thread: t, author, replies, answered }) => (
                <Card as="li" key={t.id} className={`flex flex-wrap items-center gap-3 p-4 ${t.hidden ? 'opacity-60' : ''}`}>
                  <Link to={`/desk/community/${t.id}`} className="min-w-0 flex-1"><span className="block font-medium hover:text-accent-strong">{t.pinned && <Pin className="mr-1 inline h-3.5 w-3.5 text-copper" />}{t.title}</span><span className="text-xs text-stone">{author} · {replies} repl{replies === 1 ? 'y' : 'ies'} · <When at={t.lastActivityAt} /></span></Link>
                  <div className="flex items-center gap-1">
                    {t.hidden ? <Pill tone="danger">Hidden</Pill> : t.resolved ? <Pill tone="success">Answered</Pill> : answered ? <Pill tone="accent">Staff replied</Pill> : <Pill tone="warn">Waiting</Pill>}
                    <button className="rounded p-1.5 text-stone hover:bg-ink/5" onClick={() => act(t.id, { pinned: !t.pinned }, t.pinned ? 'Unpinned' : 'Pinned')} aria-label={t.pinned ? 'Unpin' : 'Pin'} data-tip={t.pinned ? 'Unpin' : 'Pin to the top'}>{t.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}</button>
                    <button className="rounded p-1.5 text-stone hover:bg-ink/5" onClick={() => act(t.id, { resolved: !t.resolved }, t.resolved ? 'Reopened' : 'Marked answered')} aria-label="Toggle answered" data-tip={t.resolved ? 'Reopen' : 'Mark answered'}><CheckCircle2 className="h-4 w-4" /></button>
                    <button className="rounded p-1.5 text-stone hover:bg-danger/10 hover:text-danger" onClick={() => act(t.id, { hidden: !t.hidden }, t.hidden ? 'Visible again' : 'Hidden from students')} aria-label={t.hidden ? 'Show' : 'Hide'} data-tip={t.hidden ? 'Show to students' : 'Hide from students'}>{t.hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</button>
                  </div>
                </Card>
              ))}
            </ul>
          ) : <Empty icon={MessagesSquare} title={filter === 'open' ? 'Every question has a reply' : 'No discussions yet'} />;
        }}
      </Async>
    </>
  );
}

// ---------------------------------------------------------------- Messages inbox
export function DeskMessages() {
  return <NeedCohort>{(id) => <Inbox cohortId={id} />}</NeedCohort>;
}
function Inbox({ cohortId }: { cohortId: string }) {
  const list = useAcademy(() => desk.conversations(cohortId), [cohortId]);
  const [params, setParams] = useSearchParams();
  const items = list.data ?? [];
  const active = items.find((c) => c.id === params.get('c')) ?? items[0];
  return (
    <>
      <PageTitle eyebrow="Messages" title="Class chat and private messages" intro="Students can message you privately from their dashboard. Replies here go straight to them." />
      <Async state={list}>
        {() => (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-[17rem_minmax(0,1fr)]">
            <nav aria-label="Conversations" className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:block md:max-h-[70vh] md:space-y-1 md:overflow-y-auto md:px-0">
              {items.map((c) => (
                <button key={c.id} onClick={() => setParams({ c: c.id })} aria-current={active?.id === c.id} className={`press flex w-56 shrink-0 items-center gap-3 rounded-lg border px-3 py-2.5 text-left md:w-full ${active?.id === c.id ? 'border-accent bg-accent/[0.06]' : 'border-line bg-paper md:border-transparent md:bg-transparent hover:bg-ink/[0.04]'}`}>
                  {c.kind === 'class' ? <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-obsidian text-copper"><Users className="h-4 w-4" /></span> : c.kind === 'group' ? <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent/10 text-accent-strong"><Users className="h-4 w-4" /></span> : <Avatar name={c.label} />}
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{c.label}</span><span className="block truncate text-xs text-stone">{c.last ? c.last.body : 'No messages yet'}</span></span>
                  {c.unread > 0 && <span className="rounded-full bg-copper px-1.5 text-[0.7rem] font-bold text-obsidian">{c.unread}</span>}
                </button>
              ))}
            </nav>
            {active ? <ChatThread key={active.id} channel={active.id} title={active.label} privateNote={active.kind !== 'class'} /> : <Empty title="No conversations yet" />}
          </div>
        )}
      </Async>
    </>
  );
}

