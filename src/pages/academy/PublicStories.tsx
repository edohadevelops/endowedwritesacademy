import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Feather } from 'lucide-react';
import { stories, media } from '@/features/academy/api';
import { useAcademy, Async, Empty } from '@/features/academy/ui';
import { formatDay } from '@/features/academy/rules';
import { sanitizeLessonHtml } from '@/features/academy/html';
import { useHead } from '@/features/seo/useHead';

type PublicCard = Awaited<ReturnType<typeof stories.publicList>>[number];

function PublicCover({ mediaId, className = '' }: { mediaId: string | null; className?: string }) {
  const url = useAcademy(() => media.url(mediaId), [mediaId]);
  if (!mediaId || !url.data) return <div className={`bg-[radial-gradient(28rem_14rem_at_100%_0%,rgb(106_61_154/0.35),transparent),linear-gradient(135deg,rgb(var(--obsidian)),rgb(var(--accent-strong)))] ${className}`} aria-hidden />;
  return <img src={url.data} alt="" className={`object-cover ${className}`} loading="lazy" />;
}

export function PublicStoryCard({ s }: { s: PublicCard }) {
  return (
    <li>
      <Link to={`/stories/${s.slug}`} className="lift flex h-full flex-col overflow-hidden rounded-lg border border-line bg-paper">
        <PublicCover mediaId={s.coverMediaId} className="aspect-[16/9] w-full" />
        <div className="flex flex-1 flex-col p-5">
          <p className="font-serif text-xl leading-snug">{s.title}</p>
          <p className="mt-2 line-clamp-3 text-sm text-stone">{s.excerpt}</p>
          <p className="mt-auto pt-4 text-xs text-stone">{s.author} · {s.minutes} min read</p>
        </div>
      </Link>
    </li>
  );
}

/** Home page section: renders nothing until Esther features at least one story. */
export function FeaturedStories() {
  const list = useAcademy(() => stories.publicList().catch(() => []));
  const items = (list.data ?? []).slice(0, 3);
  if (!items.length) return null;
  return (
    <section aria-labelledby="stories-h" className="bg-paper">
      <div className="container-site py-16 md:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-accent">From our students</p><h2 id="stories-h" className="font-serif text-4xl font-medium leading-tight">In their own words</h2></div>
          <Link to="/stories" className="inline-flex items-center gap-1 font-medium text-accent-strong underline underline-offset-4">All stories <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <ul className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">{items.map((s) => <PublicStoryCard key={s.id} s={s} />)}</ul>
      </div>
    </section>
  );
}

export function PublicStoriesPage() {
  useHead({ title: 'Student stories', description: 'Stories from students of The Endowed Academy, in their own words.' });
  const list = useAcademy(() => stories.publicList());
  return (
    <div className="container-site py-14 md:py-20">
      <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-accent">Student stories</p>
      <h1 className="max-w-2xl font-serif text-5xl font-medium leading-[1.05]">In their own words</h1>
      <p className="mt-4 max-w-2xl text-lg text-stone">What students of The Endowed Academy learned, built and changed, shared with their permission.</p>
      <div className="mt-10">
        <Async state={list} empty={(l) => (l.length ? null : <Empty icon={Feather} title="Stories are on their way" body="As students finish the programme, some will share their stories here." />)}>
          {(items) => <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">{items.map((s) => <PublicStoryCard key={s.id} s={s} />)}</ul>}
        </Async>
      </div>
    </div>
  );
}

export function PublicStoryPage() {
  const { slug = '' } = useParams();
  const data = useAcademy(() => stories.publicGet(slug), [slug]);
  useHead({ title: data.data?.title ?? 'Student story', description: data.data?.excerpt });
  return (
    <div className="container-site max-w-3xl py-12 md:py-16">
      <Link to="/stories" className="mb-6 inline-flex items-center gap-1 text-sm text-stone hover:text-ink"><ArrowLeft className="h-4 w-4" /> All stories</Link>
      <Async state={data}>
        {(s) => (
          <article>
            <PublicCover mediaId={s.coverMediaId} className="mb-8 aspect-[16/8] w-full rounded-lg" />
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">Student story</p>
            <h1 className="mt-2 font-serif text-[2.4rem] font-medium leading-tight md:text-5xl">{s.title}</h1>
            <p className="mt-3 text-stone">{s.author}{s.publishedAt ? ` · ${formatDay(s.publishedAt.slice(0, 10))}` : ''} · {s.minutes} min read</p>
            <div className="prose-read mt-8" dangerouslySetInnerHTML={{ __html: sanitizeLessonHtml(s.html) }} />
            <div className="mt-12 rounded-lg bg-obsidian p-8 text-ivory on-dark">
              <p className="font-serif text-2xl">Want to write your own story?</p>
              <p className="mt-2 text-mist">Join the next cohort of The Endowed Academy.</p>
              <Link to="/courses" className="btn press mt-5 bg-copper text-obsidian hover:bg-copper/90">See the programme <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </article>
        )}
      </Async>
    </div>
  );
}
