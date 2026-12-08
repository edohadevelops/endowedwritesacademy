import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  BookMarked, Plus, ArrowUp, ArrowDown, Trash2, Save, Award, BadgeCheck, CreditCard, UserPlus, History, ImagePlus, X, ExternalLink, ShieldCheck, Copy,
} from 'lucide-react';
import { desk, media, catalog } from '@/features/academy/api';
import { useAcademy, useAcademySession, Async, PageTitle, Card, Empty, Pill, Field, Spinner, SectionHeading, Avatar, When } from '@/features/academy/ui';
import { formatWhen, money } from '@/features/academy/rules';
import { RichText } from '@/features/academy/RichText';
import { AppError, userMessage } from '@/lib/data/errors';
import { useToast } from '@/components/ui/Toast';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { PageTour } from '@/features/onboarding/PageTour';
import { Toggle } from '../learn/LearnPages';
import { PasswordInput } from '../AuthPages';
import { NeedCohort } from './DeskTeach';
import type { SiteContent, StaffRole, Workbook, Programme } from '@/features/academy/types';

// ---------------------------------------------------------------- Workbook
export function DeskWorkbook() {
  const data = useAcademy(() => desk.workbook());
  return <Async state={data}>{(w) => <WorkbookEditor initial={w} />}</Async>;
}
function WorkbookEditor({ initial }: { initial: Workbook }) {
  const { perms } = useAcademySession();
  const toast = useToast();
  const [book, setBook] = useState<Workbook>(initial);
  const [current, setCurrent] = useState<string | null>(initial.chapters[0]?.id ?? null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<string | null>(null);
  const upd = (patch: Partial<Workbook>) => { setBook((b) => ({ ...b, ...patch })); setDirty(true); };
  const chapter = book.chapters.find((c) => c.id === current);
  const setChapter = (patch: Partial<Workbook['chapters'][number]>) => upd({ chapters: book.chapters.map((c) => (c.id === current ? { ...c, ...patch } : c)) });
  const move = (id: string, dir: -1 | 1) => { const i = book.chapters.findIndex((c) => c.id === id); const j = i + dir; if (j < 0 || j >= book.chapters.length) return; const list = [...book.chapters]; [list[i], list[j]] = [list[j], list[i]]; upd({ chapters: list }); };
  const add = () => { const c = { id: crypto.randomUUID(), order: book.chapters.length + 1, title: `Chapter ${book.chapters.length + 1}`, html: '' }; upd({ chapters: [...book.chapters, c] }); setCurrent(c.id); };
  const save = async () => { setBusy(true); try { await desk.saveWorkbook(book); setDirty(false); toast('Workbook saved'); } catch (e) { toast(userMessage(e), 'error'); } finally { setBusy(false); } };
  const ro = !perms?.lessons;
  return (
    <>
      <PageTitle eyebrow="Workbook" title={book.title} intro="Students read the workbook inside the academy. It can’t be copied or downloaded unless you allow it." actions={!ro && <button className="btn btn-primary press" onClick={save} disabled={busy || !dirty}>{busy ? <Spinner /> : <Save className="h-4 w-4" />} {dirty ? 'Save changes' : 'Saved'}</button>} />
      <PageTour id="desk-workbook" />
      <fieldset disabled={ro} className="grid grid-cols-1 gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card className="space-y-3 p-4">
            <Field label="Title" id="wb-title"><input id="wb-title" className="input" value={book.title} onChange={(e) => upd({ title: e.target.value })} /></Field>
            <Field label="Author" id="wb-author"><input id="wb-author" className="input" value={book.author} onChange={(e) => upd({ author: e.target.value })} /></Field>
            <Field label="Note for students" id="wb-note"><textarea id="wb-note" className="input min-h-16 text-sm" value={book.note} onChange={(e) => upd({ note: e.target.value })} /></Field>
            <Toggle on={book.allowDownload} onChange={(v) => upd({ allowDownload: v })} label="Allow copying and downloading" />
          </Card>
          <Card className="p-2">
            <ol className="space-y-0.5">
              {book.chapters.map((c, i) => (
                <li key={c.id} className={`flex items-center gap-1 rounded ${c.id === current ? 'bg-accent/10' : ''}`}>
                  <button className="min-w-0 flex-1 truncate px-2 py-2 text-left text-sm" onClick={() => setCurrent(c.id)} aria-current={c.id === current}>{i + 1}. {c.title}</button>
                  {!ro && <><button className="rounded p-1 text-stone hover:bg-ink/5 disabled:opacity-30" disabled={i === 0} onClick={() => move(c.id, -1)} aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></button><button className="rounded p-1 text-stone hover:bg-ink/5 disabled:opacity-30" disabled={i === book.chapters.length - 1} onClick={() => move(c.id, 1)} aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></button></>}
                </li>
              ))}
            </ol>
            {!ro && <button className="btn btn-ghost btn-sm mt-1 w-full" onClick={add}><Plus className="h-4 w-4" /> Add a chapter</button>}
          </Card>
        </div>
        {chapter ? (
          <Card className="space-y-4 p-5">
            <div className="flex items-end gap-2"><Field label="Chapter title" id="ch-title"><input id="ch-title" className="input font-serif text-xl" value={chapter.title} onChange={(e) => setChapter({ title: e.target.value })} /></Field>{!ro && <button className="btn btn-ghost text-danger" onClick={() => setDel(chapter.id)} aria-label="Delete chapter"><Trash2 className="h-4 w-4" /></button>}</div>
            <RichText key={chapter.id} id="ch-body" label="Chapter text" value={chapter.html} onChange={(v) => setChapter({ html: v })} minHeight="min-h-[24rem]" placeholder="Paste or write the chapter here" />
          </Card>
        ) : <Empty icon={BookMarked} title="No chapters yet" />}
      </fieldset>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger title="Delete this chapter?" body="It’s removed when you save." confirmLabel="Delete" onConfirm={() => { upd({ chapters: book.chapters.filter((c) => c.id !== del) }); setCurrent(book.chapters.find((c) => c.id !== del)?.id ?? null); setDel(null); }} />
    </>
  );
}

// ---------------------------------------------------------------- Certificates
export function DeskCertificates() {
  return <NeedCohort>{(id) => <Certificates cohortId={id} />}</NeedCohort>;
}
function Certificates({ cohortId }: { cohortId: string }) {
  const { perms } = useAcademySession();
  const toast = useToast();
  const list = useAcademy(() => desk.certificates(cohortId), [cohortId]);
  const [override, setOverride] = useState<{ id: string; name: string; missing: string[] } | null>(null);
  const [revoke, setRevoke] = useState<string | null>(null);
  const issue = async (studentId: string, force = false) => { try { const c = await desk.issueCertificate(cohortId, studentId, force); toast(`Certificate ${c.code} issued`); setOverride(null); } catch (e) { toast(userMessage(e), 'error'); } };
  return (
    <>
      <PageTitle eyebrow="Certificates" title="Completion certificates" intro="A student qualifies when every published lesson is finished and every required assignment is marked complete. You can still issue one by hand." />
      <Async state={list} empty={(l) => (l.length ? null : <Empty icon={Award} title="No active students in this cohort" />)}>
        {(rows) => (
          <ul className="space-y-2">
            {rows.map(({ student, eligibility, certificate }) => (
              <Card as="li" key={student.id} className="flex flex-wrap items-center gap-4 p-4">
                <Avatar name={student.name} />
                <div className="min-w-0 flex-1 basis-[14rem]"><p className="font-medium">{student.name}</p><p className="text-xs text-stone">{certificate && !certificate.revokedAt ? <>Issued {formatWhen(certificate.issuedAt, false)} · <Link className="text-accent-strong underline" to={`/verify/${certificate.code}`}>{certificate.code}</Link></> : eligibility.eligible ? 'Has met every requirement' : `${eligibility.missing.length} requirement${eligibility.missing.length === 1 ? '' : 's'} still to finish`}</p>
                  {!eligibility.eligible && !(certificate && !certificate.revokedAt) && <details className="mt-1 text-xs text-stone"><summary className="cursor-pointer text-accent-strong">See what’s left</summary><ul className="mt-1 list-disc space-y-0.5 pl-4">{eligibility.missing.map((m) => <li key={m}>{m}</li>)}</ul></details>}</div>
                {certificate && !certificate.revokedAt ? <><Pill tone="success"><BadgeCheck className="h-3.5 w-3.5" /> Issued</Pill>{perms?.certificates && <button className="btn btn-ghost btn-sm text-danger" onClick={() => setRevoke(certificate.id)}>Revoke</button>}</>
                  : perms?.certificates && (eligibility.eligible ? <button className="btn btn-primary btn-sm press" onClick={() => issue(student.id)}><Award className="h-4 w-4" /> Issue</button> : <button className="btn btn-outline btn-sm" onClick={() => setOverride({ id: student.id, name: student.name, missing: eligibility.missing })}>Issue anyway</button>)}
              </Card>
            ))}
          </ul>
        )}
      </Async>
      <ConfirmDialog open={!!override} onClose={() => setOverride(null)} title={`Issue to ${override?.name}?`} body={<>They haven’t met every requirement yet: {override?.missing.join('; ')}. This will be noted in the activity log.</>} confirmLabel="Issue certificate" onConfirm={() => issue(override!.id, true)} />
      <ConfirmDialog open={!!revoke} onClose={() => setRevoke(null)} danger title="Revoke this certificate?" body="Anyone checking the code will see it’s no longer valid." confirmLabel="Revoke" onConfirm={async () => { await desk.revokeCertificate(revoke!); setRevoke(null); toast('Certificate revoked'); }} />
    </>
  );
}

// ---------------------------------------------------------------- Payments
export function DeskPayments() {
  const toast = useToast();
  const list = useAcademy(() => desk.payments());
  const [recon, setRecon] = useState<string | null>(null);
  const [note, setNote] = useState('');
  return (
    <>
      <PageTitle eyebrow="Payments" title="Online payments" intro="In practice mode no real money moves. When the academy goes live, payments come from Paystack and are confirmed automatically." />
      <Async state={list} empty={(l) => (l.length ? null : <Empty icon={CreditCard} title="No payments yet" />)}>
        {(rows) => (
          <>
          <ul className="space-y-2 md:hidden">
            {rows.map(({ payment: p, student, cohort }) => (
              <Card as="li" key={p.id} className="p-4 text-sm">
                <div className="flex items-start justify-between gap-3"><span className="font-medium">{student}</span><Pill tone={p.status === 'success' ? 'success' : p.status === 'pending' ? 'warn' : 'danger'}>{p.status === 'success' ? 'Paid' : p.status === 'pending' ? 'Not finished' : p.status}</Pill></div>
                <p className="mt-1 font-serif text-xl tabular-nums">{money(p.amount, p.currency)}</p>
                <p className="text-xs text-stone">{cohort} · {formatWhen(p.createdAt)}</p>
                <p className="mt-1 break-all font-mono text-xs text-stone">{p.reference}</p>
                {p.status !== 'success' && <button className="btn btn-outline btn-sm mt-2" onClick={() => setRecon(p.id)}>Mark as paid</button>}
              </Card>
            ))}
          </ul>
          <Card className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="border-b border-line bg-ivory/60 text-xs uppercase tracking-wider text-stone"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Cohort</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Reference</th><th className="px-4 py-3">Status</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ payment: p, student, email, cohort }) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3"><span className="block font-medium">{student}</span><span className="text-xs text-stone">{email}</span></td>
                    <td className="px-4 py-3">{cohort}</td>
                    <td className="px-4 py-3 tabular-nums">{money(p.amount, p.currency)}</td>
                    <td className="px-4 py-3 font-mono text-xs">{p.reference}<span className="block font-sans text-stone">{formatWhen(p.createdAt)}</span></td>
                    <td className="px-4 py-3"><Pill tone={p.status === 'success' ? 'success' : p.status === 'pending' ? 'warn' : 'danger'}>{p.status === 'success' ? 'Paid' : p.status === 'pending' ? 'Not finished' : p.status}</Pill></td>
                    <td className="px-4 py-3 text-right">{p.status !== 'success' && <button className="btn btn-ghost btn-sm" onClick={() => setRecon(p.id)}>Mark as paid</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          </>
        )}
      </Async>
      <Modal open={!!recon} onClose={() => setRecon(null)} title="Mark as paid">
        <div className="space-y-4">
          <p className="text-sm text-stone">Only do this when you can see the money in the payment provider’s dashboard. The student gets access straight away, and this is recorded with your name.</p>
          <Field label="Provider reference or note" id="recon-note"><input id="recon-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <div className="flex justify-end gap-2"><button className="btn btn-ghost" onClick={() => setRecon(null)}>Cancel</button><button className="btn btn-primary" disabled={!note.trim()} onClick={async () => { try { await desk.markPaymentReceived(recon!, note); toast('Payment recorded'); setRecon(null); setNote(''); } catch (e) { toast(userMessage(e), 'error'); } }}>Confirm</button></div>
        </div>
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------- Team
const ROLE_INFO: Record<StaffRole, string> = {
  owner: 'Everything, including the team and payments.',
  admin: 'Everything except changing the team.',
  tutor: 'Reviews work, replies in the community and messages, posts announcements.',
  assistant: 'Only what you switch on below.',
};
export function DeskTeam() {
  const { perms, me } = useAcademySession();
  const toast = useToast();
  const team = useAcademy(() => desk.team());
  const site = useAcademy(() => catalog.site());
  const [adding, setAdding] = useState(false);
  const setCan = async (k: keyof SiteContent['assistantCan'], v: boolean) => { try { await desk.saveSite({ assistantCan: { ...site.data!.assistantCan, [k]: v } }); toast('Assistant access updated'); } catch (e) { toast(userMessage(e), 'error'); } };
  return (
    <>
      <PageTitle eyebrow="Team" title="People who help run the academy" actions={perms?.team && <button className="btn btn-primary press" onClick={() => setAdding(true)}><UserPlus className="h-4 w-4" /> Add a team member</button>} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Async state={team}>
          {(people) => (
            <ul className="space-y-2">
              {people.map((p) => (
                <Card as="li" key={p.id} className={`flex flex-wrap items-center gap-x-4 gap-y-3 p-4 ${p.disabled ? 'opacity-60' : ''}`}>
                  <Avatar name={p.name} role={p.role} />
                  <div className="min-w-0 flex-1 basis-[14rem]"><p className="font-medium">{p.name}{p.id === me?.id && <span className="text-stone"> (you)</span>}</p><p className="break-all text-xs text-stone">{p.email}</p><p className="text-xs text-stone">{ROLE_INFO[p.role as StaffRole]}</p></div>
                  {perms?.team && p.role !== 'owner' && p.id !== me?.id ? (
                    <div className="flex items-center gap-2">
                      <label className="sr-only" htmlFor={`role-${p.id}`}>Role for {p.name}</label>
                      <select id={`role-${p.id}`} className="input py-1.5 text-sm" value={p.role} onChange={async (e) => { try { await desk.setStaff(p.id, { role: e.target.value as StaffRole }); toast('Role changed'); } catch (err) { toast(userMessage(err), 'error'); } }}>{(['admin', 'tutor', 'assistant'] as const).map((r) => <option key={r} value={r}>{r[0].toUpperCase() + r.slice(1)}</option>)}</select>
                      <button className="btn btn-ghost btn-sm" onClick={async () => { await desk.setStaff(p.id, { disabled: !p.disabled }); toast(p.disabled ? 'Access restored' : 'Access paused'); }}>{p.disabled ? 'Restore' : 'Pause access'}</button>
                    </div>
                  ) : <Pill tone="dark" className="capitalize">{p.role}</Pill>}
                </Card>
              ))}
            </ul>
          )}
        </Async>
        <Card className="h-fit p-5">
          <SectionHeading><span className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-accent" /> What assistants can do</span></SectionHeading>
          <Async state={site}>
            {(s) => (
              <div className="space-y-2">
                {([['reviewAssignments', 'Review assignments'], ['moderate', 'Moderate the community'], ['message', 'Reply to messages'], ['announce', 'Post announcements'], ['enrolStudents', 'Add and remove students'], ['editLessons', 'Edit lessons']] as const).map(([k, l]) => (
                  <fieldset key={k} disabled={!perms?.team}><Toggle on={s.assistantCan[k]} onChange={(v) => setCan(k, v)} label={l} /></fieldset>
                ))}
              </div>
            )}
          </Async>
        </Card>
      </div>
      {adding && <AddStaff onClose={() => setAdding(false)} />}
    </>
  );
}
function AddStaff({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ name: '', email: '', role: 'assistant' as StaffRole, password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErrors({});
    try { await desk.addStaff(f); toast(`${f.name} added. Share the password with them privately.`); onClose(); }
    catch (err) { if (err instanceof AppError && err.fields) setErrors(err.fields); else toast(userMessage(err), 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Add a team member">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Name" id="s-name" error={errors.name}><input id="s-name" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Email" id="s-email" error={errors.email}><input id="s-email" type="email" className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Role" id="s-role" error={errors.role} hint={ROLE_INFO[f.role]}><select id="s-role" className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as StaffRole })}><option value="assistant">Assistant</option><option value="tutor">Tutor</option><option value="admin">Admin</option></select></Field>
        <Field label="Starting password" id="s-pw" error={errors.password} hint="At least 12 characters with letters and numbers. They can change it in Settings."><PasswordInput id="s-pw" value={f.password} onChange={(v: string) => setF({ ...f, password: v })} autoComplete="new-password" /></Field>
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary press" disabled={busy}>{busy && <Spinner />} Add</button></div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Public pages
export function DeskSite() {
  const site = useAcademy(() => catalog.site());
  const prog = useAcademy(() => catalog.programme());
  return (
    <Async state={site}>{(s) => prog.data ? <SiteEditor initial={s} programme={prog.data} /> : null}</Async>
  );
}
function SiteEditor({ initial, programme }: { initial: SiteContent; programme: Programme }) {
  const toast = useToast();
  const [s, setS] = useState<SiteContent>(initial);
  const [p, setP] = useState<Programme>(programme);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const up = (patch: Partial<SiteContent>) => { setS((x) => ({ ...x, ...patch })); setDirty(true); };
  const upP = (patch: Partial<Programme>) => { setP((x) => ({ ...x, ...patch })); setDirty(true); };
  const save = async () => {
    setBusy(true);
    try { await desk.saveSite(s); await desk.saveProgramme({ title: p.title, tagline: p.tagline, description: p.description, outcomes: p.outcomes }); setDirty(false); toast('Website updated'); }
    catch (e) { toast(userMessage(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="pb-24">
      <PageTitle eyebrow="Public pages" title="Your website, in your words" intro="Change the words and photos visitors see. The logo and the site colours are under Blog dashboard → Settings." actions={<Link to="/" target="_blank" className="btn btn-outline"><ExternalLink className="h-4 w-4" /> Open the website</Link>} />
      <PageTour id="desk-site" />
      <div className="space-y-6">
        <Card className="space-y-4 p-5">
          <SectionHeading>Home page</SectionHeading>
          <Field label="Small line above the headline" id="h-eye"><input id="h-eye" className="input" value={s.heroEyebrow} onChange={(e) => up({ heroEyebrow: e.target.value })} /></Field>
          <Field label="Headline" id="h-title"><input id="h-title" className="input font-serif text-xl" value={s.heroTitle} onChange={(e) => up({ heroTitle: e.target.value })} /></Field>
          <Field label="Introduction" id="h-text"><textarea id="h-text" className="input min-h-20" value={s.heroText} onChange={(e) => up({ heroText: e.target.value })} /></Field>
          <PhotoField label="Home page photo (optional)" hint="Without one, the page shows a gold-thread illustration." mediaId={s.heroImageMediaId} onChange={(id) => up({ heroImageMediaId: id })} />
          <Field label="Your promise to students" id="h-prom"><textarea id="h-prom" className="input min-h-20" value={s.promise} onChange={(e) => up({ promise: e.target.value })} /></Field>
          <div>
            <p className="field-label">Three pillars</p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">{s.pillars.map((pl, i) => (
              <div key={i} className="space-y-2 rounded-md border border-line p-3"><input className="input font-medium" value={pl.title} onChange={(e) => up({ pillars: s.pillars.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} aria-label={`Pillar ${i + 1} title`} /><textarea className="input min-h-20 text-sm" value={pl.text} onChange={(e) => up({ pillars: s.pillars.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} aria-label={`Pillar ${i + 1} text`} /></div>
            ))}</div>
          </div>
        </Card>

        <Card className="space-y-4 p-5">
          <SectionHeading>The programme</SectionHeading>
          <Field label="Programme name" id="p-title"><input id="p-title" className="input" value={p.title} onChange={(e) => upP({ title: e.target.value })} /></Field>
          <Field label="One-line description" id="p-tag"><input id="p-tag" className="input" value={p.tagline} onChange={(e) => upP({ tagline: e.target.value })} /></Field>
          <Field label="About the programme" id="p-desc"><textarea id="p-desc" className="input min-h-24" value={p.description} onChange={(e) => upP({ description: e.target.value })} /></Field>
          <Field label="What students leave with" id="p-out" hint="One per line."><textarea id="p-out" className="input min-h-24" value={p.outcomes.join('\n')} onChange={(e) => upP({ outcomes: e.target.value.split('\n') })} /></Field>
        </Card>

        <Card className="space-y-4 p-5">
          <SectionHeading>About and tutors</SectionHeading>
          <div><p className="field-label">Your story</p><RichText id="founder" label="Your story" value={s.founderStory} onChange={(v) => up({ founderStory: v })} minHeight="min-h-48" /></div>
          <div className="space-y-3">
            {s.tutors.map((t, i) => (
              <div key={i} className="grid grid-cols-1 gap-3 rounded-md border border-line p-4 md:grid-cols-[10rem_minmax(0,1fr)]">
                <PhotoField compact label="Photo" mediaId={t.photoMediaId} onChange={(id) => up({ tutors: s.tutors.map((x, j) => (j === i ? { ...x, photoMediaId: id } : x)) })} />
                <div className="space-y-2">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><input className="input" value={t.name} onChange={(e) => up({ tutors: s.tutors.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} aria-label="Tutor name" placeholder="Name" /><input className="input" value={t.role} onChange={(e) => up({ tutors: s.tutors.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)) })} aria-label="Tutor role" placeholder="Role" /></div>
                  <textarea className="input min-h-20 text-sm" value={t.bio} onChange={(e) => up({ tutors: s.tutors.map((x, j) => (j === i ? { ...x, bio: e.target.value } : x)) })} aria-label="Tutor bio" placeholder="Short bio" />
                  <button className="btn btn-ghost btn-sm text-danger" onClick={() => up({ tutors: s.tutors.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /> Remove</button>
                </div>
              </div>
            ))}
            <button className="btn btn-outline btn-sm" onClick={() => up({ tutors: [...s.tutors, { name: '', role: 'Tutor', bio: '', photoMediaId: null }] })}><Plus className="h-4 w-4" /> Add a tutor</button>
          </div>
        </Card>

        <Card className="space-y-3 p-5">
          <SectionHeading>Questions people ask</SectionHeading>
          {s.faqs.map((f, i) => (
            <div key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-md border border-line p-3">
              <div className="space-y-2"><input className="input font-medium" value={f.q} onChange={(e) => up({ faqs: s.faqs.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} aria-label={`Question ${i + 1}`} /><textarea className="input min-h-16 text-sm" value={f.a} onChange={(e) => up({ faqs: s.faqs.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} aria-label={`Answer ${i + 1}`} /></div>
              <div className="flex flex-col"><button className="rounded p-1.5 text-stone hover:bg-ink/5 disabled:opacity-30" disabled={i === 0} onClick={() => { const l = [...s.faqs]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; up({ faqs: l }); }} aria-label="Move up"><ArrowUp className="h-4 w-4" /></button><button className="rounded p-1.5 text-stone hover:bg-danger/10 hover:text-danger" onClick={() => up({ faqs: s.faqs.filter((_, j) => j !== i) })} aria-label="Remove question"><Trash2 className="h-4 w-4" /></button></div>
            </div>
          ))}
          <button className="btn btn-outline btn-sm" onClick={() => up({ faqs: [...s.faqs, { q: '', a: '' }] })}><Plus className="h-4 w-4" /> Add a question</button>
        </Card>

        <Card className="space-y-4 p-5">
          <SectionHeading>Contact and certificate</SectionHeading>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Contact email" id="c-email"><input id="c-email" type="email" className="input" value={s.contactEmail} onChange={(e) => up({ contactEmail: e.target.value })} /></Field>
            <Field label="WhatsApp number" id="c-wa" hint="Leave empty to hide it."><input id="c-wa" className="input" value={s.contactWhatsApp} onChange={(e) => up({ contactWhatsApp: e.target.value })} /></Field>
          </div>
          <Field label="Note on the contact page" id="c-note"><textarea id="c-note" className="input min-h-16" value={s.contactNote} onChange={(e) => up({ contactNote: e.target.value })} /></Field>
          <Field label="How students earn the certificate" id="c-cert"><textarea id="c-cert" className="input min-h-16" value={s.certificateRules} onChange={(e) => up({ certificateRules: e.target.value })} /></Field>
        </Card>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 backdrop-blur lg:left-[16.5rem]">
        <div className="mx-auto flex max-w-6xl items-center justify-end gap-2 px-4 py-3 md:px-8"><span className="mr-auto text-sm text-stone" aria-live="polite">{dirty ? 'Unsaved changes' : 'All changes saved'}</span><button className="btn btn-primary press" onClick={save} disabled={busy || !dirty}>{busy ? <Spinner /> : <Save className="h-4 w-4" />} Publish changes</button></div>
      </div>
    </div>
  );
}

function PhotoField({ label, hint, mediaId, onChange, compact = false }: { label: string; hint?: string; mediaId: string | null; onChange: (id: string | null) => void; compact?: boolean }) {
  const toast = useToast();
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; void media.url(mediaId).then((u) => live && setUrl(u)); return () => { live = false; }; }, [mediaId]);
  const pick = async (f: File) => { setBusy(true); try { const m = await media.upload(f, 'public'); onChange(m.id); } catch (e) { toast(userMessage(e), 'error'); } finally { setBusy(false); } };
  return (
    <div>
      <p className="field-label">{label}</p>
      <div className={`flex ${compact ? 'flex-col' : 'items-center'} gap-3`}>
        <div className={`${compact ? 'aspect-square w-full' : 'h-24 w-36'} overflow-hidden rounded-md border border-line bg-ivory`}>{url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-stone"><ImagePlus className="h-6 w-6" /></div>}</div>
        <div className="flex flex-wrap gap-2">
          <label className="btn btn-outline btn-sm cursor-pointer">{busy ? <Spinner /> : <ImagePlus className="h-4 w-4" />} {mediaId ? 'Change' : 'Upload'}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); e.target.value = ''; }} /></label>
          {mediaId && <button className="btn btn-ghost btn-sm" onClick={() => onChange(null)}><X className="h-4 w-4" /> Remove</button>}
        </div>
      </div>
      {hint && <p className="field-hint mt-1">{hint}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- Activity
export function DeskActivity() {
  const list = useAcademy(() => desk.activity());
  const toast = useToast();
  return (
    <>
      <PageTitle eyebrow="Activity" title="What changed, and who did it" intro="The latest 50 actions on the desk. Useful when more than one person helps run the academy." />
      <Async state={list} empty={(l) => (l.length ? null : <Empty icon={History} title="Nothing recorded yet" />)}>
        {(items) => (
          <Card>
            <ol className="divide-y divide-line">
              {items.map((a) => (
                <li key={a.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-4 py-3 text-sm">
                  <span className="font-medium">{a.actor}</span><span>{a.action}</span><span className="min-w-0 flex-1 truncate text-stone">{a.target}</span>
                  <span className="text-xs text-stone"><When at={a.at} /></span>
                  <button className="rounded p-1 text-stone hover:bg-ink/5" onClick={() => { void navigator.clipboard?.writeText(`${a.at} ${a.actor} ${a.action} ${a.target}`); toast('Copied'); }} aria-label="Copy this line"><Copy className="h-3.5 w-3.5" /></button>
                </li>
              ))}
            </ol>
          </Card>
        )}
      </Async>
    </>
  );
}

