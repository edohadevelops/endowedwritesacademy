import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Feather, Globe, CheckCircle2, MessageSquareWarning, Ban, ExternalLink, Lock } from 'lucide-react';
import { stories } from '@/features/academy/api';
import { useAcademy, Async, PageTitle, Card, Empty, Pill, Field, Spinner, Avatar, When } from '@/features/academy/ui';
import { sanitizeLessonHtml } from '@/features/academy/html';
import { userMessage } from '@/lib/data/errors';
import { useToast } from '@/components/ui/Toast';
import { Cover, STORY_STATUS } from '../learn/StoryPages';

export function DeskStories() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as 'pending' | 'published' | 'all') ?? 'pending';
  const list = useAcademy(() => stories.queue(tab), [tab]);
  const items = list.data ?? [];
  const selected = items.find((c) => c.post.id === params.get('s')) ?? items[0];
  const pick = (id: string) => setParams({ ...(tab !== 'pending' ? { tab } : {}), s: id });
  return (
    <>
      <PageTitle eyebrow="Student stories" title="Read and publish student stories" intro="Every story waits here until you approve it. Approved stories appear on the class feed. If the student agreed, you can also feature a story on the public website." />
      <div role="tablist" aria-label="Which stories" className="mb-5 inline-flex rounded-md border border-line bg-paper p-0.5">
        {([['pending', 'Waiting for you'], ['published', 'Published'], ['all', 'All']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setParams(k === 'pending' ? {} : { tab: k })} className={`press rounded px-3 py-1.5 text-sm ${tab === k ? 'bg-accent text-white' : 'hover:bg-ink/5'}`}>{l}</button>)}
      </div>
      <Async state={list} empty={(l) => (l.length ? null : <Empty icon={Feather} title={tab === 'pending' ? 'Nothing waiting for you' : 'No stories here yet'} body={tab === 'pending' ? 'New stories from students will appear here.' : undefined} />)}>
        {() => (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
            <ul className="scrollbar-none flex gap-2 overflow-x-auto lg:block lg:space-y-2">
              {items.map((c) => (
                <li key={c.post.id} className="w-64 shrink-0 lg:w-auto">
                  <button onClick={() => pick(c.post.id)} aria-current={selected?.post.id === c.post.id} className={`w-full rounded-lg border p-3 text-left ${selected?.post.id === c.post.id ? 'border-accent bg-accent/[0.06]' : 'border-line bg-paper hover:border-accent/40'}`}>
                    <p className="line-clamp-2 font-medium">{c.post.title}</p>
                    <p className="mt-1 text-xs text-stone">{c.author.name} · <When at={c.post.submittedAt ?? c.post.updatedAt} /></p>
                    <div className="mt-2 flex flex-wrap gap-1"><Pill tone={STORY_STATUS[c.post.status].tone}>{STORY_STATUS[c.post.status].label}</Pill>{c.post.featured && <Pill tone="gold">On website</Pill>}</div>
                  </button>
                </li>
              ))}
            </ul>
            {selected && <Review key={selected.post.id + selected.post.updatedAt} c={selected} />}
          </div>
        )}
      </Async>
    </>
  );
}

type Item = Awaited<ReturnType<typeof stories.queue>>[number];
function Review({ c }: { c: Item }) {
  const toast = useToast();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const p = c.post;
  const act = async (decision: 'publish' | 'feature' | 'changes' | 'decline') => {
    setBusy(decision);
    try { await stories.review(p.id, decision, note); toast(decision === 'feature' ? 'Published and featured on the website' : decision === 'publish' ? 'Published to the class' : decision === 'changes' ? 'Sent back with your note' : 'Declined, with your note'); setNote(''); }
    catch (e) { toast(userMessage(e), 'error'); } finally { setBusy(null); }
  };
  const feature = async (v: boolean) => { try { await stories.setFeatured(p.id, v); toast(v ? 'Featured on the website' : 'Removed from the website'); } catch (e) { toast(userMessage(e), 'error'); } };
  return (
    <div className="min-w-0 space-y-4">
      <Card className="overflow-hidden">
        {p.coverMediaId && <Cover mediaId={p.coverMediaId} className="aspect-[16/7]" />}
        <div className="p-6">
          <div className="flex flex-wrap items-center gap-2"><Pill tone={STORY_STATUS[p.status].tone}>{STORY_STATUS[p.status].label}</Pill>
            {p.allowPublic ? <Pill tone="accent"><Globe className="h-3 w-3" /> May be shared publicly ({p.publicName === 'first' ? 'first name' : 'full name'})</Pill> : <Pill><Lock className="h-3 w-3" /> Class only</Pill>}</div>
          <h2 className="mt-3 font-serif text-3xl font-medium leading-tight">{p.title}</h2>
          <p className="mt-2 flex items-center gap-2 text-sm text-stone"><Avatar name={c.author.name} size="h-7 w-7" />{c.author.name} · {c.minutes} min read</p>
          <div className="prose-read mt-6 max-h-[60vh] overflow-y-auto" dangerouslySetInnerHTML={{ __html: sanitizeLessonHtml(p.html) }} />
        </div>
      </Card>
      <Card className="space-y-4 p-5" data-tour="story-review">
        {p.status === 'published' ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex-1 text-sm text-stone"><CheckCircle2 className="mr-1 inline h-4 w-4 text-success" /> Published to the class{p.featured ? ' and featured on the website' : ''}.</p>
            {p.allowPublic && (p.featured ? <button className="btn btn-outline btn-sm" onClick={() => feature(false)}>Remove from website</button> : <button className="btn btn-primary btn-sm press" onClick={() => feature(true)}><Globe className="h-4 w-4" /> Feature on website</button>)}
            {p.featured && <Link to={`/stories/${p.slug}`} target="_blank" className="btn btn-ghost btn-sm"><ExternalLink className="h-4 w-4" /> View</Link>}
            <Link to={`/desk/stories/${p.id}`} className="btn btn-ghost btn-sm">Comments ({c.comments})</Link>
          </div>
        ) : (
          <>
            <Field label="Note to the student" id="story-note" hint="Needed when you ask for changes or decline. Be kind and specific."><textarea id="story-note" className="input min-h-20" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Lovely story! Could you add one sentence about what you’ll do next?" /></Field>
            <div className="flex flex-wrap justify-end gap-2">
              <button className="btn btn-ghost text-danger" onClick={() => act('decline')} disabled={!!busy || note.trim().length < 5}>{busy === 'decline' ? <Spinner /> : <Ban className="h-4 w-4" />} Decline</button>
              <button className="btn btn-outline" onClick={() => act('changes')} disabled={!!busy || note.trim().length < 5}>{busy === 'changes' ? <Spinner /> : <MessageSquareWarning className="h-4 w-4" />} Ask for changes</button>
              <button className="btn btn-outline press" onClick={() => act('publish')} disabled={!!busy}>{busy === 'publish' ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} Publish to the class</button>
              {p.allowPublic && <button className="btn btn-primary press" onClick={() => act('feature')} disabled={!!busy}>{busy === 'feature' ? <Spinner /> : <Globe className="h-4 w-4" />} Publish and feature on website</button>}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
