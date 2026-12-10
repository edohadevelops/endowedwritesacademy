import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, CalendarClock, CheckCircle2, ClipboardList, ExternalLink, FileUp, Link2, Type, Upload, X, MessageSquareQuote, History, Users, MessageSquare,
  Pin, Search, Send, PenLine, Plus, Trash2, Sparkles, BookMarked, ChevronLeft, ChevronRight, Minus, Lock, CheckCheck, Mail, UsersRound,
} from 'lucide-react';
import { learn, chat, writing, media, desk } from '@/features/academy/api';
import { useAcademy, useAcademySession, Async, PageTitle, Card, Empty, Pill, Field, Spinner, When, Avatar, LockedNotice, SectionHeading } from '@/features/academy/ui';
import { formatWhen, relative, wordCount } from '@/features/academy/rules';
import { onStatus, type RealtimeStatus } from '@/features/academy/realtime';
import { sanitizeLessonHtml, textToHtml, htmlToText } from '@/features/academy/html';
import { AppError, userMessage } from '@/lib/data/errors';
import { formatBytes } from '@/lib/utils/format';
import { useToast } from '@/components/ui/Toast';
import { ConfirmDialog } from '@/components/ui/Modal';
import { PageTour } from '@/features/onboarding/PageTour';
import { STATE_LABEL } from './LearnPages';

// ---------------------------------------------------------------- Assignments
export function AssignmentsPage() {
  const data = useAcademy(() => learn.assignments());
  const [filter, setFilter] = useState<'all' | 'open' | 'done'>('open');
  return (
    <>
      <PageTitle eyebrow="Assignments" title="Your work" intro="Hand in each assignment here. Esther’s feedback appears with it." />
      <PageTour id="learn-assignments" />
      <div role="tablist" aria-label="Filter assignments" className="mb-5 inline-flex rounded-md border border-line bg-paper p-0.5" data-tour="assign-filter">
        {([['open', 'To do'], ['done', 'Handed in'], ['all', 'All']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className={`press rounded px-3 py-1.5 text-sm ${filter === k ? 'bg-accent text-white' : 'text-ink hover:bg-ink/5'}`}>{l}</button>)}
      </div>
      <Async state={data} empty={(l) => (l.length ? null : <Empty icon={ClipboardList} title="No assignments yet" body="Assignments appear here as the weeks open." />)}>
        {(list) => {
          const shown = list.filter((a) => filter === 'all' || (filter === 'open' ? ['todo', 'overdue', 'needs_revision'].includes(a.state) : ['submitted', 'complete'].includes(a.state)));
          if (!shown.length) return <Empty icon={CheckCheck} title={filter === 'open' ? 'Nothing to do right now' : 'Nothing handed in yet'} />;
          return (
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 motion-stagger" data-tour="assign-list">
              {shown.map(({ assignment: a, week, state, latest, group }) => (
                <li key={a.id}>
                  <Link to={`/learn/assignments/${a.id}`} className="lift flex h-full flex-col rounded-lg border border-line bg-paper p-5">
                    <div className="flex items-start justify-between gap-3"><p className="font-serif text-lg leading-snug">{a.title}</p><Pill tone={STATE_LABEL[state].tone}>{STATE_LABEL[state].label}</Pill></div>
                    <p className="mt-1 text-xs text-stone">{week ? `Week ${week.index}` : 'Course'}{a.groupWork ? ` · group work${group ? ` (${group.name})` : ''}` : ''}{a.shareWithClass ? ' · shared with the class' : ''}{a.requiredForCertificate ? ' · needed for your certificate' : ''}</p>
                    <p className={`mt-auto flex items-center gap-1.5 pt-4 text-sm ${state === 'overdue' ? 'text-danger' : 'text-stone'}`}><CalendarClock className="h-4 w-4" /> Due {formatWhen(a.dueAt)} · {relative(a.dueAt)}</p>
                    {latest?.feedback && <p className="mt-1 flex items-center gap-1.5 text-sm text-accent-strong"><MessageSquareQuote className="h-4 w-4" /> Feedback from Esther</p>}
                  </Link>
                </li>
              ))}
            </ul>
          );
        }}
      </Async>
    </>
  );
}

export function AssignmentDetail() {
  const { assignmentId = '' } = useParams();
  const data = useAcademy(() => learn.assignment(assignmentId), [assignmentId]);
  return (
    <>
      <Link to="/learn/assignments" className="mb-4 inline-flex items-center gap-1 text-sm text-stone hover:text-ink"><ArrowLeft className="h-4 w-4" /> All assignments</Link>
      <Async state={data}>
        {(d) => {
          const latest = d.history[0];
          const canSubmit = d.cohortOpen && (!latest || (latest.status !== 'complete' && (d.assignment.allowResubmit || latest.status === 'needs_revision')));
          return (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <div className="min-w-0 space-y-6">
                <div>
                  <div className="flex flex-wrap items-center gap-2"><Pill tone={STATE_LABEL[d.state].tone}>{STATE_LABEL[d.state].label}</Pill>{d.assignment.shareWithClass && <Pill tone="accent"><Users className="h-3 w-3" /> Classmates can read submissions</Pill>}</div>
                  <h1 className="mt-3 font-serif text-[2.1rem] font-medium leading-tight">{d.assignment.title}</h1>
                  <p className={`mt-1 flex items-center gap-1.5 text-sm ${d.state === 'overdue' ? 'font-medium text-danger' : 'text-stone'}`}><CalendarClock className="h-4 w-4" /> Due {formatWhen(d.assignment.dueAt)} ({relative(d.assignment.dueAt)})</p>
                </div>
                <Card className="p-5"><div className="prose-lesson" dangerouslySetInnerHTML={{ __html: sanitizeLessonHtml(d.assignment.instructionsHtml) }} /></Card>
                {d.assignment.groupWork && (d.group ? (
                  <Card className="flex flex-wrap items-center gap-4 border-copper/40 bg-copper/[0.06] p-5" data-tour="my-group">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-copper/20 text-[#6B5310]"><UsersRound className="h-5 w-5" /></span>
                    <div className="min-w-0 flex-1"><p className="font-medium">You’re in {d.group.name}</p><p className="text-sm text-stone">With {d.group.members.join(', ')}. One of you hands in for the whole group.</p></div>
                    <Link to={`/learn/messages?c=${encodeURIComponent(d.group.channel)}`} className="btn btn-primary btn-sm press"><MessageSquare className="h-4 w-4" /> Group chat</Link>
                  </Card>
                ) : (
                  <Card className="p-5 text-sm text-stone"><UsersRound className="mr-1 inline h-4 w-4" /> This is group work. Esther will put you in a group soon, and your group chat will appear in Messages.</Card>
                ))}
                {latest?.feedback && (
                  <Card className="border-accent/30 bg-accent/[0.03] p-5 motion-fade-up" data-tour="feedback">
                    <p className="flex items-center gap-2 font-medium text-accent-strong"><MessageSquareQuote className="h-5 w-5" /> Feedback from {d.feedbackBy(latest.feedback.by)}</p>
                    <div className="prose-lesson mt-3" dangerouslySetInnerHTML={{ __html: sanitizeLessonHtml(latest.feedback.html) }} />
                    <p className="mt-3 text-xs text-stone"><When at={latest.feedback.at} /></p>
                  </Card>
                )}
                {canSubmit && (!d.assignment.groupWork || d.group) ? <SubmitForm assignment={d.assignment} resubmit={!!latest} /> : !d.cohortOpen ? (
                  <Card className="p-5 text-sm text-stone"><Lock className="mr-1 inline h-4 w-4" /> Your cohort isn’t open, so work can’t be handed in right now.</Card>
                ) : null}
                {d.gallery.length > 0 && (
                  <section aria-labelledby="gallery-h">
                    <SectionHeading id="gallery-h">From your classmates</SectionHeading>
                    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {d.gallery.map((g) => (
                        <Card as="li" key={g.id} className="p-4">
                          <p className="flex items-center gap-2 font-medium"><Avatar name={g.author} size="h-7 w-7" />{g.author}</p>
                          {g.text && <p className="mt-2 line-clamp-4 text-sm">{g.text}</p>}
                          {g.link && <a href={g.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm text-accent-strong underline">Open their document <ExternalLink className="h-3.5 w-3.5" /></a>}
                          {g.fileMediaId && <FileLink mediaId={g.fileMediaId} name={g.fileName} />}
                        </Card>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
              <aside className="space-y-4">
                <Card className="p-5">
                  <SectionHeading><span className="flex items-center gap-2"><History className="h-5 w-5 text-accent" /> What you’ve handed in</span></SectionHeading>
                  {d.history.length ? (
                    <ol className="space-y-3">
                      {d.history.map((s) => (
                        <li key={s.id} className="rounded-md border border-line p-3 text-sm">
                          <div className="flex items-center justify-between gap-2"><span className="font-medium">Version {s.version}</span><Pill tone={STATE_LABEL[s.status === 'submitted' ? 'submitted' : s.status].tone}>{STATE_LABEL[s.status === 'submitted' ? 'submitted' : s.status].label}</Pill></div>
                          <p className="mt-1 text-xs text-stone">{d.group && s.by ? `${s.by} · ` : ''}Received {formatWhen(s.submittedAt)}{s.submittedAt > d.assignment.dueAt ? ' · after the deadline' : ''}</p>
                          {s.link && <a href={s.link} target="_blank" rel="noopener noreferrer" className="mt-1 block truncate text-accent-strong underline">{s.link}</a>}
                          {s.fileMediaId && <FileLink mediaId={s.fileMediaId} name={s.fileName} />}
                          {s.text && <p className="mt-1 line-clamp-3 text-stone">{s.text}</p>}
                        </li>
                      ))}
                    </ol>
                  ) : <p className="text-sm text-stone">Nothing yet. Your receipt appears here after you hand in.</p>}
                </Card>
              </aside>
            </div>
          );
        }}
      </Async>
    </>
  );
}

function FileLink({ mediaId, name }: { mediaId: string; name: string | null }) {
  const url = useAcademy(() => media.url(mediaId), [mediaId]);
  return url.data ? <a href={url.data} target="_blank" rel="noopener" className="mt-1 inline-flex items-center gap-1 text-sm text-accent-strong underline"><FileUp className="h-3.5 w-3.5" />{name ?? 'File'}</a> : <span className="mt-1 block text-xs text-stone">{name}</span>;
}

function SubmitForm({ assignment, resubmit }: { assignment: Awaited<ReturnType<typeof learn.assignment>>['assignment']; resubmit: boolean }) {
  const toast = useToast();
  const draftKey = `endowed.submission.${assignment.id}`;
  const modes = [assignment.acceptLink && 'link', assignment.acceptFile && 'file', assignment.acceptText && 'text'].filter(Boolean) as ('link' | 'file' | 'text')[];
  const [mode, setMode] = useState(modes[0]);
  const [link, setLink] = useState('');
  const [text, setText] = useState(() => { try { return localStorage.getItem(draftKey) ?? ''; } catch { return ''; } });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState<'idle' | 'uploading' | 'done'>('idle');
  const [pct, setPct] = useState(0);
  useEffect(() => { try { if (text) localStorage.setItem(draftKey, text); } catch { /* storage may be off */ } }, [text, draftKey]);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError('');
    if (file && file.size > 20 * 1024 * 1024) { setError('That file is larger than 20 MB. Save it as a PDF or share a Google Docs link instead.'); return; }
    setPhase('uploading'); setPct(8);
    const tick = setInterval(() => setPct((p) => Math.min(92, p + 12)), 120);
    try {
      await learn.submit(assignment.id, { file: mode === 'file' ? file : null, link: mode === 'link' ? link : undefined, text: mode === 'text' ? text : undefined });
      setPct(100); setPhase('done');
      try { localStorage.removeItem(draftKey); } catch { /* ignore */ }
      toast('Handed in. Esther has been told.');
    } catch (err) {
      setPhase('idle'); setError(err instanceof AppError ? err.message : 'That didn’t go through. Check your connection and try again. Nothing was lost.');
    } finally { clearInterval(tick); }
  };
  if (phase === 'done') return (
    <Card className="border-success/30 bg-success/5 p-5 motion-scale-in" role="status">
      <p className="flex items-center gap-2 font-medium text-success"><CheckCircle2 className="h-5 w-5" /> Received</p>
      <p className="mt-1 text-sm text-stone">Your work is saved and listed under “What you’ve handed in”. You’ll get a notification when there’s feedback.</p>
    </Card>
  );
  return (
    <Card className="p-5" data-tour="submit">
      <form onSubmit={submit} noValidate>
        <p className="font-serif text-xl">{resubmit ? 'Hand in a new version' : 'Hand in your work'}</p>
        {modes.length > 1 && (
          <div className="mt-3 inline-flex rounded-md border border-line p-0.5" role="radiogroup" aria-label="How to hand in">
            {modes.map((m) => <button type="button" key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={`press inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-sm ${mode === m ? 'bg-accent text-white' : 'hover:bg-ink/5'}`}>{m === 'link' ? <><Link2 className="h-4 w-4" /> Google Docs link</> : m === 'file' ? <><Upload className="h-4 w-4" /> Upload a file</> : <><Type className="h-4 w-4" /> Type it here</>}</button>)}
          </div>
        )}
        <div className="mt-4">
          {mode === 'link' && <Field label="Link to your document" id="sub-link" hint="In Google Docs, press Share and set it to “Anyone with the link can view”, then paste the link here."><input id="sub-link" type="url" inputMode="url" className="input" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/document/d/…" /></Field>}
          {mode === 'file' && (
            <div>
              <label htmlFor="sub-file" className={`press flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center ${file ? 'border-accent bg-accent/5' : 'border-line hover:border-accent/50'}`}>
                <FileUp className="h-7 w-7 text-accent" aria-hidden />
                {file ? <span className="font-medium">{file.name} <span className="font-normal text-stone">({formatBytes(file.size)})</span></span> : <span className="font-medium">Choose a file</span>}
                <span className="text-xs text-stone">PDF, Word, text or image · up to 20 MB</span>
              </label>
              <input id="sub-file" type="file" className="sr-only" accept=".pdf,.doc,.docx,.txt,.rtf,.odt,.png,.jpg,.jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              {file && <button type="button" className="mt-2 inline-flex items-center gap-1 text-sm text-stone hover:text-danger" onClick={() => setFile(null)}><X className="h-3.5 w-3.5" /> Remove file</button>}
            </div>
          )}
          {mode === 'text' && <Field label="Your answer" id="sub-text" hint={`${wordCount(text)} words · saved on this device as you type`}><textarea id="sub-text" className="input min-h-48 leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} /></Field>}
        </div>
        {error && <p className="field-error mt-3" role="alert">{error}</p>}
        {phase === 'uploading' && <div className="mt-4" role="status" aria-label="Uploading"><div className="h-2 overflow-hidden rounded-full bg-accent/10"><div className="h-full bg-accent transition-[width] duration-150" style={{ width: `${pct}%` }} /></div><p className="mt-1 text-xs text-stone">Sending… {pct}%</p></div>}
        <button className="btn btn-primary press mt-4" disabled={phase === 'uploading' || (mode === 'file' ? !file : mode === 'link' ? !link.trim() : !text.trim())}>{phase === 'uploading' ? <Spinner /> : <Send className="h-4 w-4" />} {resubmit ? 'Hand in new version' : 'Hand in'}</button>
      </form>
    </Card>
  );
}

// ---------------------------------------------------------------- Community
export function CommunityPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const [term, setTerm] = useState(q);
  const list = useAcademy(() => learn.threads({ q }), [q]);
  const [asking, setAsking] = useState(false);
  return (
    <>
      <PageTitle eyebrow="Community" title="Class discussion" intro="Ask questions, share ideas and help each other. Esther and the team reply here too." actions={<button className="btn btn-primary press" onClick={() => setAsking(true)} data-tour="ask"><Plus className="h-4 w-4" /> Ask a question</button>} />
      <PageTour id="learn-community" />
      <form role="search" className="mb-5 flex gap-2" onSubmit={(e) => { e.preventDefault(); setParams(term.trim() ? { q: term.trim() } : {}); }}>
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone" /><input className="input pl-9" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search discussions" aria-label="Search discussions" /></div>
        <button className="btn btn-outline">Search</button>
      </form>
      {asking && <AskForm onDone={() => setAsking(false)} />}
      <Async state={list} empty={(l) => (l.length ? null : <Empty icon={MessageSquare} title={q ? 'No discussions match' : 'No discussions yet'} body={q ? 'Try different words.' : 'Start the first one.'} />)}>
        {(items) => (
          <ul className="space-y-2 motion-stagger" data-tour="threads">
            {items.map((t) => (
              <li key={t.thread.id}>
                <Link to={`/learn/community/${t.thread.id}`} className="lift flex items-start gap-3 rounded-lg border border-line bg-paper p-4">
                  <Avatar name={t.author?.name ?? '?'} role={t.author?.role} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">{t.thread.pinned && <Pin className="h-3.5 w-3.5 text-copper" aria-label="Pinned" />}<span className="font-medium">{t.thread.title}</span></span>
                    <span className="mt-0.5 block text-xs text-stone">{t.author?.name}{t.lesson ? ` · about “${t.lesson}”` : ''} · <When at={t.thread.lastActivityAt} /></span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    {t.thread.resolved ? <Pill tone="success">Answered</Pill> : t.staffReplied ? <Pill tone="accent">Esther replied</Pill> : null}
                    <span className="text-xs text-stone">{t.replies} repl{t.replies === 1 ? 'y' : 'ies'}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Async>
    </>
  );
}

function AskForm({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErrors({});
    try { const t = await learn.postThread({ title, body }); toast('Posted'); onDone(); navigate(`/learn/community/${t.id}`); }
    catch (err) { if (err instanceof AppError && err.fields) setErrors(err.fields); else toast(userMessage(err), 'error'); }
    finally { setBusy(false); }
  };
  return (
    <Card className="mb-5 p-5 motion-scale-in">
      <form onSubmit={submit} className="space-y-3" noValidate>
        <Field label="Your question" id="ask-title" error={errors.title}><input id="ask-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus maxLength={160} /></Field>
        <Field label="Details" id="ask-body" error={errors.body}><textarea id="ask-body" className="input min-h-28" value={body} onChange={(e) => setBody(e.target.value)} /></Field>
        <div className="flex gap-2"><button className="btn btn-primary press" disabled={busy}>{busy && <Spinner />} Post</button><button type="button" className="btn btn-ghost" onClick={onDone}>Cancel</button></div>
      </form>
    </Card>
  );
}

export function ThreadPage() {
  const { threadId = '' } = useParams();
  const base = useLocation().pathname.startsWith('/desk') ? '/desk/community' : '/learn/community';
  const data = useAcademy(() => learn.thread(threadId), [threadId]);
  const toast = useToast();
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await learn.reply(threadId, reply); setReply(''); } catch (err) { toast(userMessage(err), 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="mx-auto max-w-3xl">
      <Link to={base} className="mb-4 inline-flex items-center gap-1 text-sm text-stone hover:text-ink"><ArrowLeft className="h-4 w-4" /> All discussions</Link>
      <Async state={data}>
        {(t) => (
          <>
            <Card className="p-6">
              <div className="flex flex-wrap items-center gap-2">{t.thread.resolved && <Pill tone="success">Answered</Pill>}{t.thread.pinned && <Pill tone="gold">Pinned</Pill>}</div>
              <h1 className="mt-2 font-serif text-3xl font-medium leading-tight">{t.thread.title}</h1>
              <p className="mt-2 flex items-center gap-2 text-sm text-stone"><Avatar name={t.author.name} role={t.author.role} size="h-7 w-7" />{t.author.name}{t.author.role !== 'student' && <Pill tone="dark">Staff</Pill>} · <When at={t.thread.createdAt} /></p>
              <p className="mt-4 whitespace-pre-line leading-relaxed">{t.thread.body}</p>
              {(t.isAuthor || t.canModerate) && <button className="btn btn-outline btn-sm mt-4" onClick={() => learn.setResolved(t.thread.id, !t.thread.resolved)}>{t.thread.resolved ? 'Mark as not answered' : 'Mark as answered'}</button>}
            </Card>
            <ol className="mt-4 space-y-3 motion-stagger" aria-label="Replies">
              {t.replies.map(({ reply: r, author }) => (
                <li key={r.id} className={`rounded-lg border p-4 ${author.role !== 'student' ? 'border-accent/30 bg-accent/[0.04]' : 'border-line bg-paper'}`}>
                  <p className="flex items-center gap-2 text-sm"><Avatar name={author.name} role={author.role} size="h-7 w-7" /><span className="font-medium">{author.name}</span>{author.role !== 'student' && <Pill tone="dark">Staff</Pill>}<span className="text-stone">· <When at={r.createdAt} /></span></p>
                  <p className="mt-2 whitespace-pre-line">{r.body}</p>
                </li>
              ))}
            </ol>
            <form onSubmit={send} className="mt-5 rounded-lg border border-line bg-paper p-4">
              <label htmlFor="reply" className="field-label">Your reply</label>
              <textarea id="reply" className="input min-h-24" value={reply} onChange={(e) => setReply(e.target.value)} />
              <button className="btn btn-primary press mt-2" disabled={busy || !reply.trim()}>{busy && <Spinner />} Reply</button>
            </form>
          </>
        )}
      </Async>
    </div>
  );
}

// ---------------------------------------------------------------- Messages
export function MessagesPage({ deskChannels }: { deskChannels?: { id: string; label: string; unread: number }[] }) {
  const [params, setParams] = useSearchParams();
  const channels = useAcademy(async (): Promise<{ id: string; label: string; unread: number; kind: 'class' | 'dm' | 'group'; sub?: string }[]> => (deskChannels ? deskChannels.map((c) => ({ ...c, kind: c.id.startsWith('dm') ? 'dm' as const : c.id.startsWith('group') ? 'group' as const : 'class' as const })) : learn.channels()), [deskChannels]);
  const wanted = params.get('c');
  const list = channels.data ?? [];
  const active = list.find((c) => c.id === wanted || (wanted === 'dm' && c.kind === 'dm')) ?? list[0];
  return (
    <>
      {!deskChannels && <PageTitle eyebrow="Messages" title="Talk to your class and Esther" intro="The class chat is for everyone in your cohort. Group chats are just for your group, and messages to Esther are private." />}
      <PageTour id="learn-messages" />
      <Async state={channels} empty={(l) => (l.length ? null : <Empty icon={Mail} title="Messages open when you join a cohort" />)}>
        {() => (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-[15rem_minmax(0,1fr)]">
            <nav aria-label="Conversations" className="scrollbar-none flex gap-2 overflow-x-auto md:flex-col md:overflow-visible" data-tour="channels">
              {list.map((c) => (
                <button key={c.id} onClick={() => setParams({ c: c.id })} aria-current={active?.id === c.id} className={`press flex shrink-0 items-center gap-3 rounded-lg border px-3 py-2.5 text-left ${active?.id === c.id ? 'border-accent bg-accent/[0.06]' : 'border-line bg-paper hover:border-accent/40'}`}>
                  {c.kind === 'dm' ? <Mail className="h-5 w-5 text-accent" /> : c.kind === 'group' ? <UsersRound className="h-5 w-5 text-copper" /> : <Users className="h-5 w-5 text-accent" />}
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{c.label}</span>{c.sub && <span className="block truncate text-xs text-stone">{c.sub}</span>}</span>
                  {c.unread > 0 && <span className="rounded-full bg-copper px-1.5 text-[0.7rem] font-bold text-obsidian">{c.unread}</span>}
                </button>
              ))}
            </nav>
            {active && <ChatThread key={active.id} channel={active.id} title={active.sub ? `${active.label} · ${active.sub}` : active.label} privateNote={active.kind !== 'class'} />}
          </div>
        )}
      </Async>
    </>
  );
}

function LiveDot() {
  const [s, setS] = useState<RealtimeStatus>('offline');
  useEffect(() => onStatus(setS), []);
  return (
    <span className="inline-flex items-center gap-1.5" role="status" data-testid="live-status" data-tip={s === 'live' ? 'New messages appear as they’re sent' : 'You’re offline. Messages will appear when you reconnect.'}>
      <span className={`h-2 w-2 rounded-full ${s === 'live' ? 'bg-success' : 'bg-stone/50'}`} aria-hidden />{s === 'live' ? 'Live' : 'Offline'}
    </span>
  );
}

export function ChatThread({ channel, title, privateNote }: { channel: string; title: string; privateNote: boolean }) {
  const msgs = useAcademy(() => chat.messages(channel), [channel]);
  const { perms } = useAcademySession();
  const toast = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  // Staff only: suggested replies for the question a student is waiting on.
  const helper = !!perms?.message && !channel.startsWith('class:');
  const suggest = useAcademy(() => (helper ? desk.suggest(channel) : Promise.resolve({ question: null, matches: [] })), [channel, helper]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [saveToLibrary, setSaveToLibrary] = useState(true);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs.data?.length]);
  const waitingOn = suggest.data?.question ?? null;
  const send = async (e: FormEvent) => {
    e.preventDefault(); if (!text.trim()) return;
    setBusy(true);
    const body = text; setText('');
    try {
      await chat.send(channel, body);
      if (helper && saveToLibrary && waitingOn) { const r = await desk.learnAnswer(waitingOn, body); if (r === 'added') toast('Reply saved to your answer library'); }
      setHidden([]);
    } catch (err) { setText(body); toast(userMessage(err), 'error'); } finally { setBusy(false); }
  };
  const use = (m: { id: string; answer: string }) => { setText(m.answer); void desk.rateSuggestion(m.id, 'used'); setSaveToLibrary(false); input.current?.focus(); };
  const dismiss = (id: string) => { setHidden((h) => [...h, id]); void desk.rateSuggestion(id, 'dismissed'); };
  const shown = (suggest.data?.matches ?? []).filter((m) => !hidden.includes(m.id));
  return (
    <Card className="flex h-[70vh] min-h-[26rem] flex-col overflow-hidden" data-tour="chat">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3"><p className="min-w-0 truncate font-medium">{title}</p><span className="flex shrink-0 items-center gap-3 text-xs text-stone">{privateNote && <span>Private</span>}<LiveDot /></span></div>
      <div className="flex-1 space-y-3 overflow-y-auto bg-ivory/60 p-4" aria-live="polite">
        <Async state={msgs} empty={(l) => (l.length ? null : <p className="pt-10 text-center text-sm text-stone">No messages yet. Say hello.</p>)}>
          {(items) => (
            <ol className="space-y-3">
              {items.map(({ message: m, author, mine }, i) => {
                const showName = !mine && items[i - 1]?.author.id !== author.id;
                return (
                  <li key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`group max-w-[80%] ${mine ? 'items-end' : ''}`}>
                      {showName && <p className="mb-1 text-xs font-medium text-stone">{author.name}{author.role !== 'student' ? ' · Staff' : ''}</p>}
                      <div className={`rounded-2xl px-4 py-2.5 text-[0.95rem] leading-snug ${mine ? 'rounded-br-md bg-accent text-white' : author.role !== 'student' ? 'rounded-bl-md bg-obsidian text-ivory' : 'rounded-bl-md bg-paper text-ink ring-1 ring-line'}`}>
                        <p className="whitespace-pre-line break-words">{m.body}</p>
                      </div>
                      <p className={`mt-0.5 flex items-center gap-2 text-[0.68rem] text-stone ${mine ? 'justify-end' : ''}`}><When at={m.createdAt} />{perms?.moderate && !mine && <button className="opacity-0 transition-opacity hover:text-danger group-hover:opacity-100 focus:opacity-100" onClick={() => chat.hide(m.id)}>Hide</button>}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Async>
        <div ref={end} />
      </div>
      {helper && shown.length > 0 && (
        <div className="motion-fade border-t border-line bg-accent/[0.04] px-3 py-2.5" data-testid="suggestions" aria-label="Suggested replies">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-accent-strong"><Sparkles className="h-3.5 w-3.5" /> Answers you’ve given to similar questions <span className="font-normal text-stone">· only you see these</span></p>
          <ul className="mt-2 space-y-1.5">
            {shown.map((m) => (
              <li key={m.id} className="flex items-start gap-2 rounded-md border border-line bg-paper p-2.5 text-sm">
                <span className="min-w-0 flex-1"><span className="line-clamp-2">{m.answer}</span><span className="mt-0.5 block text-xs text-stone">For “{m.question.slice(0, 70)}{m.question.length > 70 ? '…' : ''}”{m.confidence === 'high' ? ' · close match' : ''}</span></span>
                <button type="button" className="btn btn-outline btn-sm shrink-0" onClick={() => use(m)}>Use</button>
                <button type="button" className="shrink-0 rounded p-1.5 text-stone hover:bg-ink/5 hover:text-ink" onClick={() => dismiss(m.id)} aria-label="Not a good match" data-tip="Not a good match. It will be suggested less."><X className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {helper && waitingOn && (
        <label className="flex items-center gap-2 border-t border-line bg-paper px-3 pt-2 text-xs text-stone">
          <input type="checkbox" checked={saveToLibrary} onChange={(e) => setSaveToLibrary(e.target.checked)} className="h-3.5 w-3.5 accent-[rgb(var(--accent))]" />
          Save my reply to the answer library, so it can be suggested next time
        </label>
      )}
      <form onSubmit={send} className="flex items-end gap-2 border-t border-line bg-paper p-3">
        <label htmlFor={`msg-${channel}`} className="sr-only">Message</label>
        <textarea ref={input} id={`msg-${channel}`} rows={1} className="input max-h-32 min-h-[2.6rem] flex-1 resize-none" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (e.currentTarget.form as HTMLFormElement).requestSubmit(); } }} placeholder="Write a message" />
        <button className="btn btn-primary press h-[2.6rem] w-11 px-0" disabled={busy || !text.trim()} aria-label="Send"><Send className="h-4 w-4" /></button>
      </form>
    </Card>
  );
}

// ---------------------------------------------------------------- Writing Lab
export function WritingLab() {
  const [params, setParams] = useSearchParams();
  const prompts = useAcademy(() => writing.prompts());
  const drafts = useAcademy(() => writing.drafts());
  const openId = params.get('draft');
  const fromPrompt = params.get('prompt');
  const navigate = useNavigate();
  useEffect(() => {
    if (!fromPrompt) return;
    void writing.create(fromPrompt).then((d) => navigate(`/learn/writing?draft=${d.id}`, { replace: true }));
  }, [fromPrompt, navigate]);
  if (openId) return <DraftEditor draftId={openId} onClose={() => setParams({})} />;
  return (
    <>
      <PageTitle eyebrow="Writing Lab" title="Build your writing habit" intro="A quiet place to practise. Your drafts are private unless you choose to hand them in." actions={<button className="btn btn-primary press" onClick={async () => { const d = await writing.create(null); setParams({ draft: d.id }); }}><Plus className="h-4 w-4" /> New draft</button>} />
      <PageTour id="learn-writing" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="prompts-h">
          <SectionHeading id="prompts-h">Prompts</SectionHeading>
          <Async state={prompts} empty={(l) => (l.length ? null : <Empty icon={Sparkles} title="Prompts appear each week" />)}>
            {(list) => (
              <ul className="space-y-3">
                {list.map((p, i) => (
                  <Card as="li" key={p.id} data-tour={i === 0 ? 'prompt' : undefined} className={`p-5 ${i === 0 ? 'border-copper/50 bg-gradient-to-br from-paper to-copper/10' : ''}`}>
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6B5310]">Week {p.weekIndex}{i === 0 ? ' · this week' : ''}</p>
                    <p className="mt-2 font-serif text-lg leading-snug">{p.text}</p>
                    <button className="btn btn-outline btn-sm press mt-3 bg-paper" onClick={async () => { const d = await writing.create(p.id); setParams({ draft: d.id }); }}><PenLine className="h-4 w-4" /> Write</button>
                  </Card>
                ))}
              </ul>
            )}
          </Async>
        </section>
        <section aria-labelledby="drafts-h">
          <SectionHeading id="drafts-h">Your drafts</SectionHeading>
          <Async state={drafts} empty={(l) => (l.length ? null : <Empty icon={PenLine} title="No drafts yet" body="Pick a prompt or start a new draft." />)}>
            {(list) => (
              <ul className="space-y-2">
                {list.map((d) => (
                  <li key={d.id}><button onClick={() => setParams({ draft: d.id })} className="lift flex w-full items-center gap-3 rounded-lg border border-line bg-paper p-4 text-left"><PenLine className="h-5 w-5 shrink-0 text-accent" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{d.title}</span><span className="text-xs text-stone">{d.wordCount} words · edited <When at={d.updatedAt} /></span></span></button></li>
                ))}
              </ul>
            )}
          </Async>
        </section>
      </div>
    </>
  );
}

function DraftEditor({ draftId, onClose }: { draftId: string; onClose: () => void }) {
  const d = useAcademy(() => writing.draft(draftId), [draftId]);
  const prompts = useAcademy(() => writing.prompts());
  const [title, setTitle] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [state, setState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [confirm, setConfirm] = useState(false);
  const loaded = d.data;
  useEffect(() => { if (loaded && text === null) { setText(htmlToText(loaded.html.replace(/<\/p>/g, '</p>\n\n'))); setTitle(loaded.title); } }, [loaded, text]);
  useEffect(() => {
    if (text === null || title === null || !loaded) return;
    if (text === htmlToText(loaded.html.replace(/<\/p>/g, '</p>\n\n')) && title === loaded.title) return;
    setState('saving');
    const t = setTimeout(async () => { try { await writing.save(draftId, { title, html: textToHtml(text), text }); setState('saved'); } catch { setState('error'); } }, 800);
    return () => clearTimeout(t);
  }, [text, title, draftId, loaded]);
  const prompt = useMemo(() => prompts.data?.find((p) => p.id === loaded?.promptId), [prompts.data, loaded?.promptId]);
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-center justify-between gap-3">
        <button className="btn btn-ghost btn-sm" onClick={onClose}><ArrowLeft className="h-4 w-4" /> Writing Lab</button>
        <span className="text-xs text-stone" aria-live="polite">{state === 'saving' ? 'Saving…' : state === 'error' ? 'Couldn’t save. Keep this tab open and try again.' : 'Saved'}</span>
        <button className="btn btn-ghost btn-sm text-danger" onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" /> Delete</button>
      </div>
      {prompt && <p className="mb-4 rounded-lg border border-copper/40 bg-copper/10 p-4 font-serif text-lg leading-snug">{prompt.text}</p>}
      <Async state={d}>
        {() => (
          <Card className="p-6 md:p-10">
            <label htmlFor="draft-title" className="sr-only">Title</label>
            <input id="draft-title" className="w-full border-0 bg-transparent font-serif text-3xl font-medium focus:outline-none" value={title ?? ''} onChange={(e) => setTitle(e.target.value)} placeholder="Title" />
            <label htmlFor="draft-body" className="sr-only">Your writing</label>
            <textarea id="draft-body" className="prose-read mt-4 min-h-[50vh] w-full resize-none border-0 bg-transparent focus:outline-none" value={text ?? ''} onChange={(e) => setText(e.target.value)} placeholder="Start writing. Don’t edit yet, just get it down." />
            <p className="mt-4 border-t border-line pt-3 text-sm text-stone tabular-nums">{wordCount(text ?? '')} words</p>
          </Card>
        )}
      </Async>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} danger title="Delete this draft?" body="This can’t be undone." confirmLabel="Delete" onConfirm={async () => { await writing.remove(draftId); onClose(); }} />
    </div>
  );
}

// ---------------------------------------------------------------- Workbook
export function WorkbookPage() {
  const data = useAcademy(() => learn.workbook());
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [size, setSize] = useState(1);
  const bodyRef = useRef<HTMLDivElement>(null);
  const book = data.data?.book;
  const current = book?.chapters.find((c) => c.id === (chapterId ?? data.data?.position?.chapterId)) ?? book?.chapters[0];
  const idx = book && current ? book.chapters.indexOf(current) : -1;
  useEffect(() => {
    if (!current) return;
    void learn.saveReading(current.id, 0);
    window.scrollTo({ top: 0 });
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Async state={data}>
      {(w) => w.locked ? (
        <LockedNotice title="The workbook opens with your cohort" message="Once you’re enrolled in a running cohort, you can read the workbook here." action={<Link to="/learn" className="btn btn-primary">Back home</Link>} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <PageTour id="learn-workbook" />
          <nav aria-label="Chapters" className="lg:sticky lg:top-20 lg:self-start" data-tour="toc">
            <details className="group rounded-lg border border-line bg-paper p-3 lg:border-0 lg:bg-transparent lg:p-0" open={typeof window !== 'undefined' && window.innerWidth >= 1024}>
            <summary className="flex cursor-pointer list-none items-center gap-2 font-serif text-lg lg:pointer-events-none"><BookMarked className="h-5 w-5 text-accent" /> Contents<span className="ml-auto text-sm font-sans text-stone lg:hidden">{current ? `${current.order}. ${current.title}` : ''}</span></summary>
            <ol className="mt-3 space-y-1">
              {w.book.chapters.map((c) => <li key={c.id}><button onClick={() => setChapterId(c.id)} aria-current={c.id === current?.id} className={`w-full rounded px-3 py-2 text-left text-sm ${c.id === current?.id ? 'bg-accent/10 font-medium text-accent-strong' : 'hover:bg-ink/5'}`}>{c.order}. {c.title}</button></li>)}
            </ol>
            <p className="mt-4 text-xs text-stone">{w.book.note}</p>
            </details>
          </nav>
          <article className="min-w-0">
            <div className="mb-4 flex items-center justify-between gap-3">
              <p className="text-sm text-stone">{w.book.title} · {w.book.author}</p>
              <div className="flex items-center gap-1" role="group" aria-label="Text size">
                <button className="btn btn-outline btn-sm" onClick={() => setSize((s) => Math.max(0.85, s - 0.1))} aria-label="Smaller text"><Minus className="h-3.5 w-3.5" /></button>
                <button className="btn btn-outline btn-sm" onClick={() => setSize((s) => Math.min(1.5, s + 0.1))} aria-label="Larger text"><Plus className="h-3.5 w-3.5" /></button>
              </div>
            </div>
            {current ? (
              <Card className="p-6 md:p-10">
                <h1 className="font-serif text-3xl font-medium">{current.title}</h1>
                <div ref={bodyRef} className={`prose-read mt-6 ${w.book.allowDownload ? '' : 'no-copy'}`} style={{ fontSize: `${1.15 * size}rem` }} onContextMenu={(e) => !w.book.allowDownload && e.preventDefault()} dangerouslySetInnerHTML={{ __html: sanitizeLessonHtml(current.html) }} />
                <div className="mt-10 flex justify-between gap-3 border-t border-line pt-5">
                  {idx > 0 ? <button className="btn btn-outline" onClick={() => setChapterId(w.book.chapters[idx - 1].id)}><ChevronLeft className="h-4 w-4" /> Previous</button> : <span />}
                  {idx < w.book.chapters.length - 1 && <button className="btn btn-primary" onClick={() => setChapterId(w.book.chapters[idx + 1].id)}>Next chapter <ChevronRight className="h-4 w-4" /></button>}
                </div>
              </Card>
            ) : <Empty title="The workbook is being prepared" />}
          </article>
        </div>
      )}
    </Async>
  );
}
