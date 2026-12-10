import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom';
import { ArrowLeft, Feather, HandHeart, ImagePlus, MessageCircle, PenLine, Send, Trash2, X, Globe, Lock, Clock, CheckCircle2, AlertCircle } from 'lucide-react';
import { stories, media } from '@/features/academy/api';
import { useAcademy, Async, PageTitle, Card, Empty, Pill, Field, Spinner, Avatar, When } from '@/features/academy/ui';
import { RichText } from '@/features/academy/RichText';
import { sanitizeLessonHtml } from '@/features/academy/html';
import { wordCount } from '@/features/academy/rules';
import { AppError, userMessage } from '@/lib/data/errors';
import { useToast } from '@/components/ui/Toast';
import { ConfirmDialog } from '@/components/ui/Modal';
import type { StoryStatus } from '@/features/academy/types';

export const STORY_STATUS: Record<StoryStatus, { label: string; tone: 'neutral' | 'accent' | 'warn' | 'success' | 'danger' }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  pending: { label: 'Waiting for Esther', tone: 'accent' },
  changes: { label: 'Changes suggested', tone: 'warn' },
  published: { label: 'Published', tone: 'success' },
  declined: { label: 'Not published', tone: 'danger' },
};

export function Cover({ mediaId, className = '' }: { mediaId: string | null; className?: string }) {
  const url = useAcademy(() => media.url(mediaId), [mediaId]);
  if (!mediaId || !url.data) return null;
  return <img src={url.data} alt="" className={`w-full object-cover ${className}`} loading="lazy" />;
}

type Card_ = Awaited<ReturnType<typeof stories.feed>>[number];
function StoryCard({ c, showStatus = false }: { c: Card_; showStatus?: boolean }) {
  return (
    <Card as="li" className="lift overflow-hidden">
      <Link to={c.post.status === 'published' ? `/learn/stories/${c.post.id}` : `/learn/stories/${c.post.id}/edit`} className="flex h-full flex-col">
        {c.post.coverMediaId && <Cover mediaId={c.post.coverMediaId} className="aspect-[16/8]" />}
        <div className="flex flex-1 flex-col p-5">
          {showStatus && <div className="mb-2"><Pill tone={STORY_STATUS[c.post.status].tone}>{STORY_STATUS[c.post.status].label}</Pill></div>}
          <p className="font-serif text-xl leading-snug">{c.post.title}</p>
          <p className="mt-2 line-clamp-3 text-sm text-ink/80">{c.excerpt || 'Nothing written yet.'}</p>
          <div className="mt-auto flex items-center gap-2 pt-4 text-xs text-stone">
            <Avatar name={c.author.name} size="h-6 w-6" /><span className="truncate">{c.author.name}</span><span>·</span><span>{c.minutes} min read</span>
            {c.post.status === 'published' && <span className="ml-auto flex items-center gap-3"><span className="flex items-center gap-1"><HandHeart className="h-3.5 w-3.5" />{c.post.applause.length}</span><span className="flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" />{c.comments}</span></span>}
          </div>
        </div>
      </Link>
    </Card>
  );
}

export function StoriesPage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as 'everyone' | 'class' | 'mine') ?? 'everyone';
  const feed = useAcademy(() => (tab === 'mine' ? stories.mine() : stories.feed(tab)), [tab]);
  return (
    <>
      <PageTitle eyebrow="Student stories" title="Stories from the class" intro="Share what you’re learning, a win, or something that changed for you. Esther reads every story before it’s published."
        actions={<Link to="/learn/stories/new" className="btn btn-primary press" data-tour="write-story"><Feather className="h-4 w-4" /> Write a story</Link>} />
      <div role="tablist" aria-label="Which stories" className="mb-5 inline-flex rounded-md border border-line bg-paper p-0.5">
        {([['everyone', 'Everyone'], ['class', 'My class'], ['mine', 'My stories']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setParams(k === 'everyone' ? {} : { tab: k })} className={`press rounded px-3 py-1.5 text-sm ${tab === k ? 'bg-accent text-white' : 'hover:bg-ink/5'}`}>{l}</button>)}
      </div>
      <Async state={feed} empty={(l) => (l.length ? null : <Empty icon={Feather} title={tab === 'mine' ? 'You haven’t written a story yet' : 'No stories yet'} body={tab === 'mine' ? 'Your first one can be short: one thing you learned and what you’ll do with it.' : 'Be the first to share one.'} action={<Link to="/learn/stories/new" className="btn btn-primary">Write a story</Link>} />)}>
        {(list) => <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 motion-stagger">{list.map((c) => <StoryCard key={c.post.id} c={c} showStatus={tab === 'mine'} />)}</ul>}
      </Async>
    </>
  );
}

export function StoryEditor() {
  const { storyId } = useParams();
  const existing = useAcademy(() => (storyId ? stories.get(storyId) : Promise.resolve(null)), [storyId]);
  if (storyId && existing.data === undefined) return <Async state={existing}>{() => null}</Async>;
  return <EditorForm key={storyId ?? 'new'} initial={existing.data ?? null} />;
}

function EditorForm({ initial }: { initial: Awaited<ReturnType<typeof stories.get>> | null }) {
  const toast = useToast();
  const navigate = useNavigate();
  const p = initial?.post;
  const [id, setId] = useState<string | undefined>(p?.id);
  const [title, setTitle] = useState(p?.title ?? '');
  const [html, setHtml] = useState(p?.html ?? '');
  const [cover, setCover] = useState<string | null>(p?.coverMediaId ?? null);
  const [allowPublic, setAllowPublic] = useState(p?.allowPublic ?? false);
  const [publicName, setPublicName] = useState<'full' | 'first'>(p?.publicName ?? 'first');
  const [busy, setBusy] = useState<'save' | 'submit' | 'photo' | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [del, setDel] = useState(false);
  const words = wordCount(html.replace(/<[^>]+>/g, ' '));
  const status = p?.status ?? 'draft';
  const save = async (): Promise<string | null> => {
    setErrors({});
    try {
      const saved = await stories.save({ id, title, html, coverMediaId: cover, allowPublic, publicName });
      setId(saved.id);
      if (!id) navigate(`/learn/stories/${saved.id}/edit`, { replace: true });
      return saved.id;
    } catch (err) { if (err instanceof AppError && err.fields) setErrors(err.fields); else toast(userMessage(err), 'error'); return null; }
  };
  const onSave = async (e?: FormEvent) => { e?.preventDefault(); setBusy('save'); const ok = await save(); setBusy(null); if (ok) toast(status === 'published' ? 'Saved. Esther will review the changes before they show.' : 'Draft saved'); };
  const onSubmit = async () => {
    setBusy('submit');
    const sid = await save();
    if (sid) { try { await stories.submit(sid); toast('Sent to Esther. You’ll get a notification when she’s read it.'); navigate('/learn/stories?tab=mine'); } catch (err) { toast(userMessage(err), 'error'); } }
    setBusy(null);
  };
  const photo = async (f: File) => { setBusy('photo'); try { const m = await media.upload(f, 'story'); setCover(m.id); } catch (err) { toast(userMessage(err), 'error'); } finally { setBusy(null); } };
  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/learn/stories?tab=mine" className="mb-4 inline-flex items-center gap-1 text-sm text-stone hover:text-ink"><ArrowLeft className="h-4 w-4" /> My stories</Link>
      {p && status !== 'draft' && (
        <div className={`mb-5 flex items-start gap-3 rounded-lg border p-4 text-sm ${status === 'changes' ? 'border-warn/40 bg-warn/5' : status === 'declined' ? 'border-danger/30 bg-danger/5' : 'border-line bg-paper'}`} role="status">
          {status === 'pending' ? <Clock className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> : status === 'published' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />}
          <div>
            <p className="font-medium">{status === 'pending' ? 'Esther is reading this story.' : status === 'published' ? 'This story is published. If you change it, Esther will read it again before the changes show.' : status === 'changes' ? 'Esther suggested a few changes' : 'Esther didn’t publish this story'}</p>
            {p.reviewNote && <p className="mt-1 whitespace-pre-line text-ink/80">“{p.reviewNote}”</p>}
          </div>
        </div>
      )}
      <form onSubmit={onSave} className="space-y-5" noValidate>
        <Card className="overflow-hidden">
          {cover ? (
            <div className="relative"><Cover mediaId={cover} className="aspect-[16/7]" /><button type="button" className="absolute right-3 top-3 rounded-full bg-obsidian/70 p-2 text-ivory hover:bg-obsidian" onClick={() => setCover(null)} aria-label="Remove cover photo"><X className="h-4 w-4" /></button></div>
          ) : (
            <label className="flex cursor-pointer items-center justify-center gap-2 border-b border-dashed border-line bg-ivory/60 py-6 text-sm text-stone hover:text-ink">
              {busy === 'photo' ? <Spinner /> : <ImagePlus className="h-5 w-5" />} Add a cover photo (optional)
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void photo(f); e.target.value = ''; }} />
            </label>
          )}
          <div className="p-5 md:p-8">
            <label htmlFor="story-title" className="sr-only">Title</label>
            <input id="story-title" className="w-full border-0 bg-transparent font-serif text-3xl font-medium placeholder:text-stone/60 focus:outline-none" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Give your story a title" maxLength={140} />
            {errors.title && <p className="field-error mt-1" role="alert">{errors.title}</p>}
            <div className="mt-4"><RichText id="story-body" label="Your story" value={html} onChange={setHtml} minHeight="min-h-[18rem]" placeholder="What happened, what you learned, and what you’ll do next…" /></div>
            <p className="mt-2 text-xs text-stone tabular-nums">{words} words{words < 40 ? ' · at least 40 to send it to Esther' : ''}</p>
          </div>
        </Card>
        <Card className="space-y-3 p-5">
          <p className="font-medium">Who can read it</p>
          <p className="flex items-start gap-2 text-sm text-stone"><Lock className="mt-0.5 h-4 w-4 shrink-0" /> Once Esther approves it, students in the academy can read it, applaud and comment.</p>
          <label className="flex items-start gap-3 rounded-md border border-line p-3">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-[rgb(var(--accent))]" checked={allowPublic} onChange={(e) => setAllowPublic(e.target.checked)} />
            <span className="text-sm"><span className="flex items-center gap-1.5 font-medium"><Globe className="h-4 w-4 text-accent" /> Esther may also share it on the public website</span><span className="text-stone">Only if she chooses to feature it. You can untick this any time.</span></span>
          </label>
          {allowPublic && (
            <Field label="Name to show on the website" id="story-name">
              <select id="story-name" className="input" value={publicName} onChange={(e) => setPublicName(e.target.value as 'full' | 'first')}><option value="first">First name only</option><option value="full">Full name</option></select>
            </Field>
          )}
        </Card>
        <div className="flex flex-wrap items-center gap-2">
          {id && status !== 'published' && <button type="button" className="btn btn-ghost text-danger" onClick={() => setDel(true)}><Trash2 className="h-4 w-4" /> Delete</button>}
          <span className="flex-1" />
          <button className="btn btn-outline press" disabled={!!busy}>{busy === 'save' && <Spinner />} {status === 'published' ? 'Save changes' : 'Save draft'}</button>
          {status !== 'published' && status !== 'pending' && <button type="button" className="btn btn-primary press" onClick={onSubmit} disabled={!!busy || words < 40 || title.trim().length < 4}>{busy === 'submit' ? <Spinner /> : <Send className="h-4 w-4" />} Send to Esther</button>}
        </div>
      </form>
      <ConfirmDialog open={del} onClose={() => setDel(false)} danger title="Delete this story?" body="This can’t be undone." confirmLabel="Delete" onConfirm={async () => { await stories.remove(id!); toast('Story deleted'); navigate('/learn/stories?tab=mine'); }} />
    </div>
  );
}

export function StoryPage() {
  const { storyId = '' } = useParams();
  const { pathname } = useLocation();
  const inDesk = pathname.startsWith('/desk');
  const data = useAcademy(() => stories.get(storyId), [storyId]);
  const toast = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [storyId]);
  const send = async (e: FormEvent) => { e.preventDefault(); setBusy(true); try { await stories.comment(storyId, text); setText(''); } catch (err) { toast(userMessage(err), 'error'); } finally { setBusy(false); } };
  return (
    <div className="mx-auto max-w-3xl">
      <Link to={inDesk ? '/desk/stories' : '/learn/stories'} className="mb-4 inline-flex items-center gap-1 text-sm text-stone hover:text-ink"><ArrowLeft className="h-4 w-4" /> {inDesk ? 'Student stories' : 'All stories'}</Link>
      <Async state={data}>
        {(s) => (
          <article>
            {s.post.coverMediaId && <Cover mediaId={s.post.coverMediaId} className="mb-6 aspect-[16/8] rounded-lg" />}
            {s.post.status !== 'published' && <div className="mb-3"><Pill tone={STORY_STATUS[s.post.status].tone}>{STORY_STATUS[s.post.status].label}</Pill></div>}
            <h1 className="font-serif text-[2.3rem] font-medium leading-tight md:text-[2.7rem]">{s.post.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-stone">
              <Avatar name={s.author.name} size="h-8 w-8" /><span className="font-medium text-ink">{s.author.name}</span>{s.author.headline && <span>· {s.author.headline}</span>}
              <span>· {s.minutes} min read</span>{s.post.publishedAt && <span>· <When at={s.post.publishedAt} /></span>}
              {s.post.featured && <Pill tone="gold"><Globe className="h-3 w-3" /> On the website</Pill>}
              {s.isAuthor && <Link to={`/learn/stories/${s.post.id}/edit`} className="ml-auto inline-flex items-center gap-1 text-accent-strong underline underline-offset-2"><PenLine className="h-3.5 w-3.5" /> Edit</Link>}
            </div>
            <div className="prose-read mt-8" dangerouslySetInnerHTML={{ __html: sanitizeLessonHtml(s.post.html) }} />
            {s.post.status === 'published' && (
              <>
                <div className="mt-10 flex items-center gap-3 border-y border-line py-4">
                  <button className={`btn press ${s.applauded ? 'bg-copper text-obsidian' : 'btn-outline'}`} onClick={() => stories.applaud(s.post.id)} aria-pressed={s.applauded} disabled={inDesk}><HandHeart className="h-4 w-4" /> {s.applauded ? 'Applauded' : 'Applaud'}</button>
                  <span className="text-sm text-stone">{s.post.applause.length} applause · {s.thread.length} comment{s.thread.length === 1 ? '' : 's'}</span>
                </div>
                <section aria-labelledby="comments-h" className="mt-6">
                  <h2 id="comments-h" className="font-serif text-2xl">Comments</h2>
                  <ol className="mt-4 space-y-3">
                    {s.thread.map(({ comment: c, author }) => (
                      <li key={c.id} className={`group rounded-lg border p-4 ${author.role !== 'student' ? 'border-accent/30 bg-accent/[0.04]' : 'border-line bg-paper'}`}>
                        <p className="flex items-center gap-2 text-sm"><Avatar name={author.name} role={author.role} size="h-7 w-7" /><span className="font-medium">{author.name}</span>{author.role !== 'student' && <Pill tone="dark">Staff</Pill>}<span className="text-stone">· <When at={c.createdAt} /></span>
                          {s.canModerate && <button className="ml-auto text-xs text-stone opacity-0 transition-opacity hover:text-danger group-hover:opacity-100 focus:opacity-100" onClick={() => stories.hideComment(c.id)}>Hide</button>}</p>
                        <p className="mt-2 whitespace-pre-line">{c.body}</p>
                      </li>
                    ))}
                  </ol>
                  {!inDesk && (
                    <form onSubmit={send} className="mt-4 rounded-lg border border-line bg-paper p-4">
                      <label htmlFor="story-comment" className="field-label">Add a comment</label>
                      <textarea id="story-comment" className="input min-h-20" value={text} onChange={(e) => setText(e.target.value)} placeholder="Encourage, ask, or share what this made you think of" />
                      <button className="btn btn-primary press mt-2" disabled={busy || !text.trim()}>{busy && <Spinner />} Comment</button>
                    </form>
                  )}
                </section>
              </>
            )}
          </article>
        )}
      </Async>
    </div>
  );
}

