import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronLeft, ChevronRight, Headphones, Video, Bookmark, BookmarkPlus, ListVideo, X, Timer,
  Pause, Play, RotateCcw, Focus, Lock, PlayCircle, ExternalLink, FileText, MessageSquare, RefreshCw, Gauge, Trash2,
} from 'lucide-react';
import { learn, writing } from '@/features/academy/api';
import { useAcademy, useAcademySession, Async, LockedNotice, Pill, Spinner, When } from '@/features/academy/ui';
import { duration, LOCK_MESSAGES, minutesLabel, type LockReason } from '@/features/academy/rules';
import { useToast } from '@/components/ui/Toast';
import { PageTour } from '@/features/onboarding/PageTour';
import { Celebrate } from '../AuthPages';
import { sanitizeLessonHtml } from '@/features/academy/html';
import type { Bookmark as BM } from '@/features/academy/types';

type Loaded = Extract<Awaited<ReturnType<typeof learn.lesson>>, { locked: false }>;
const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

export default function LessonStudio() {
  const { lessonId = '' } = useParams();
  const data = useAcademy(() => learn.lesson(lessonId), [lessonId]);
  const course = useAcademy(() => learn.course().catch(() => []), []);
  return (
    <div className="min-h-screen bg-ivory">
      <Async state={data} rows={4}>
        {(res) => res.locked ? (
          <div className="px-4 py-16">
            <LockedNotice title={res.title} message={LOCK_MESSAGES[res.reason as LockReason] || 'This lesson is closed.'} availableAt={res.reason === 'not_released' ? res.availableAt : null} action={<Link className="btn btn-primary" to="/learn/course">Back to the course</Link>} />
          </div>
        ) : <Studio key={res.lesson.id} res={res} weeks={course.data ?? []} />}
      </Async>
    </div>
  );
}

function Studio({ res, weeks }: { res: Loaded; weeks: Awaited<ReturnType<typeof learn.course>> }) {
  const { me } = useAcademySession();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { lesson, week } = res;
  const startAt = params.get('t') ? Number(params.get('t')) : res.progress?.positionSec ?? 0;
  const [mode, setMode] = useState<'video' | 'audio'>(me?.preferences.dataSaver && res.audioUrl ? 'audio' : res.videoUrl ? 'video' : 'audio');
  const [speed, setSpeed] = useState(1);
  const [showCurriculum, setShowCurriculum] = useState(false);
  const [focus, setFocus] = useState(false);
  const [tab, setTab] = useState<'overview' | 'materials' | 'case' | 'transcript' | 'notes' | 'discuss'>('overview');
  const [complete, setComplete] = useState(!!res.progress?.completedAt);
  const [justFinished, setJustFinished] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const [resumed, setResumed] = useState<number | null>(null);
  const el = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const position = useRef(startAt);
  const played = useRef(0);
  const lastTick = useRef<number | null>(null);

  const flush = useCallback(() => {
    const p = played.current; played.current = 0;
    void learn.saveProgress(lesson.id, position.current, p);
  }, [lesson.id]);

  // Save on a gentle interval, and when leaving the page.
  useEffect(() => {
    const t = setInterval(() => { if (played.current > 0) flush(); }, 15000);
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onHide);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onHide); flush(); };
  }, [flush]);

  const src = mode === 'audio' ? res.audioUrl : res.videoUrl;
  const onLoaded = () => {
    const m = el.current; if (!m) return;
    m.playbackRate = speed;
    const at = position.current;
    if (at > 5 && (!m.duration || at < m.duration - 5)) { m.currentTime = at; if (!params.get('t') && resumed === null) setResumed(at); }
  };
  const onTime = () => {
    const m = el.current; if (!m) return;
    const t = m.currentTime;
    if (lastTick.current != null && !m.paused) {
      const d = t - lastTick.current;
      if (d > 0 && d < 2.5 * Math.max(speed, 1)) played.current += d; // real playback, not a seek
    }
    lastTick.current = t;
    position.current = t;
  };
  const onEnded = async () => {
    flush();
    if (!complete) { await learn.setComplete(lesson.id, true); setComplete(true); setJustFinished(true); }
  };
  const switchMode = (m: 'video' | 'audio') => { if (el.current) position.current = el.current.currentTime; lastTick.current = null; setMediaError(false); setMode(m); };
  const changeSpeed = (s: number) => { setSpeed(s); if (el.current) el.current.playbackRate = s; };
  const toggleComplete = async () => { const v = !complete; await learn.setComplete(lesson.id, v); setComplete(v); if (v) setJustFinished(true); toast(v ? 'Marked as complete' : 'Marked as not complete'); };
  const seek = (t: number) => { if (el.current) { el.current.currentTime = t; void el.current.play().catch(() => {}); } };

  const allLessons = useMemo(() => weeks.flatMap((w) => w.lessons), [weeks]);

  return (
    <div className={`lg:grid ${showCurriculum && !focus ? 'lg:grid-cols-[20rem_minmax(0,1fr)]' : ''}`}>
      <PageTour id="learn-lesson" />
      {/* Curriculum: a sidebar on large screens, a drawer on phones. */}
      {showCurriculum && !focus && (
        <>
          <div className="fixed inset-0 z-40 bg-obsidian/50 lg:hidden" onClick={() => setShowCurriculum(false)} />
          <aside className="motion-drawer fixed inset-y-0 left-0 z-50 w-[85vw] max-w-xs overflow-y-auto border-r border-line bg-paper lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-auto lg:max-w-none" aria-label="Course lessons">
            <div className="sticky top-0 flex items-center justify-between border-b border-line bg-paper px-4 py-3"><p className="font-serif text-lg">Course</p><button className="rounded p-2 hover:bg-ink/5" onClick={() => setShowCurriculum(false)} aria-label="Close lesson list"><X className="h-4 w-4" /></button></div>
            <ol className="p-2">
              {weeks.map((w) => (
                <li key={w.week.id} className="mb-2">
                  <p className="px-2 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-stone">Week {w.week.index}</p>
                  <ul>
                    {w.lessons.map((l) => (
                      <li key={l.lesson.id}>
                        {l.open ? (
                          <Link to={`/learn/lesson/${l.lesson.id}`} aria-current={l.lesson.id === lesson.id ? 'page' : undefined} className={`flex items-center gap-2 rounded px-2 py-2 text-sm ${l.lesson.id === lesson.id ? 'bg-accent/10 font-medium text-accent-strong' : 'hover:bg-ink/[0.04]'}`}>
                            {l.complete || (l.lesson.id === lesson.id && complete) ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" /> : <PlayCircle className="h-4 w-4 shrink-0 text-accent" />}<span className="line-clamp-2">{l.lesson.title}</span>
                          </Link>
                        ) : <span className="flex items-center gap-2 px-2 py-2 text-sm text-stone"><Lock className="h-4 w-4 shrink-0" /><span className="line-clamp-2">{l.lesson.title}</span></span>}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </aside>
        </>
      )}

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-ivory/95 px-3 backdrop-blur md:px-6">
          <Link to={res.preview ? '/desk/curriculum' : '/learn/course'} className="btn btn-ghost btn-sm" aria-label={res.preview ? 'Back to the desk' : 'Back to the course'}><ArrowLeft className="h-4 w-4" /><span className="hidden sm:inline">{res.preview ? 'Desk' : 'Course'}</span></Link>
          {!focus && <button className="btn btn-ghost btn-sm" onClick={() => setShowCurriculum((s) => !s)} aria-pressed={showCurriculum} data-tip="Show every lesson" data-tour="studio-list"><ListVideo className="h-4 w-4" /><span className="hidden sm:inline">Lessons</span></button>}
          <p className="min-w-0 flex-1 truncate text-center text-sm font-medium text-stone">Week {week.index} · {week.title}</p>
          <button className={`btn btn-sm ${focus ? 'btn-dark' : 'btn-ghost'}`} onClick={() => setFocus((f) => !f)} aria-pressed={focus} data-tip="Hide distractions and use a study timer" data-tour="studio-focus"><Focus className="h-4 w-4" /><span className="hidden sm:inline">{focus ? 'Exit focus' : 'Focus'}</span></button>
        </header>
        {res.preview && <p className="bg-copper/90 px-4 py-1.5 text-center text-xs font-medium text-obsidian">Staff preview. Students see this lesson only when its week opens.</p>}

        <div className={`mx-auto px-3 py-5 md:px-6 ${focus ? 'max-w-4xl' : 'max-w-5xl'}`}>
          <div className={focus ? 'grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]' : ''}>
            <div className="min-w-0">
              {/* Player */}
              <div className="overflow-hidden rounded-lg bg-obsidian shadow-cover" data-tour="studio-player">
                {src && !mediaError ? (
                  mode === 'video' ? (
                    <video
                      ref={el} key={`v-${src}`} src={src} controls playsInline preload="metadata"
                      controlsList="nodownload noplaybackrate" disablePictureInPicture={false} onContextMenu={(e) => e.preventDefault()}
                      onLoadedMetadata={onLoaded} onTimeUpdate={onTime} onPause={flush} onEnded={onEnded} onError={() => setMediaError(true)} onSeeking={() => { lastTick.current = null; }}
                      className="aspect-video w-full bg-black" aria-label={`Lesson video: ${lesson.title}`}
                    />
                  ) : (
                    <div className="on-dark flex flex-col items-center gap-4 px-6 py-10 text-center text-ivory">
                      <span className="grid h-20 w-20 place-items-center rounded-full bg-copper/15"><Headphones className="h-9 w-9 text-copper" aria-hidden /></span>
                      <p className="font-serif text-xl">{lesson.title}</p>
                      <p className="text-sm text-mist">Audio version · uses much less data than video</p>
                      <audio ref={el} key={`a-${src}`} src={src} controls preload="metadata" controlsList="nodownload noplaybackrate" onContextMenu={(e) => e.preventDefault()}
                        onLoadedMetadata={onLoaded} onTimeUpdate={onTime} onPause={flush} onEnded={onEnded} onError={() => setMediaError(true)} onSeeking={() => { lastTick.current = null; }}
                        className="w-full max-w-md" aria-label={`Lesson audio: ${lesson.title}`} />
                    </div>
                  )
                ) : (
                  <div className="on-dark flex aspect-video flex-col items-center justify-center gap-3 p-6 text-center text-ivory" role="alert">
                    <p className="font-serif text-xl">{mediaError ? 'The recording didn’t load' : 'The recording for this lesson is coming soon'}</p>
                    {mediaError && <p className="max-w-sm text-sm text-mist">Your connection may have dropped. Your place is saved at {duration(position.current)}.</p>}
                    <div className="flex flex-wrap justify-center gap-2">
                      {mediaError && <button className="btn bg-copper text-obsidian" onClick={() => { setMediaError(false); lastTick.current = null; }}><RefreshCw className="h-4 w-4" /> Try again</button>}
                      {mediaError && mode === 'video' && res.audioUrl && <button className="btn border border-white/20 text-ivory" onClick={() => switchMode('audio')}><Headphones className="h-4 w-4" /> Listen instead</button>}
                    </div>
                  </div>
                )}
              </div>

              {/* Player tools */}
              <div className="mt-3 flex flex-wrap items-center gap-2" data-tour="studio-tools">
                {res.videoUrl && res.audioUrl && (
                  <div className="inline-flex rounded-md border border-line bg-paper p-0.5" role="group" aria-label="Watch or listen">
                    <button className={`press inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-sm ${mode === 'video' ? 'bg-accent text-white' : 'text-ink hover:bg-ink/5'}`} aria-pressed={mode === 'video'} onClick={() => switchMode('video')}><Video className="h-4 w-4" /> Video</button>
                    <button className={`press inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-sm ${mode === 'audio' ? 'bg-accent text-white' : 'text-ink hover:bg-ink/5'}`} aria-pressed={mode === 'audio'} onClick={() => switchMode('audio')} data-tip="Saves data: plays only the sound"><Headphones className="h-4 w-4" /> Audio</button>
                  </div>
                )}
                <label className="inline-flex items-center gap-1.5 rounded-md border border-line bg-paper px-2 py-1 text-sm">
                  <Gauge className="h-4 w-4 text-stone" aria-hidden /><span className="sr-only">Speed</span>
                  <select className="bg-transparent py-0.5 pr-1 focus:outline-none" value={speed} onChange={(e) => changeSpeed(Number(e.target.value))} aria-label="Playback speed">
                    {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
                  </select>
                </label>
                <BookmarkButton lessonId={lesson.id} note={res.note} getTime={() => el.current?.currentTime ?? position.current} />
                <span className="flex-1" />
                <button className={`btn press btn-sm ${complete ? 'bg-success/10 text-success' : 'btn-outline'}`} onClick={toggleComplete} aria-pressed={complete} data-tour="studio-complete">
                  {complete ? <><CheckCircle2 className="h-4 w-4" /> Completed</> : <><Check className="h-4 w-4" /> Mark as complete</>}
                </button>
              </div>
              {resumed !== null && (
                <p className="motion-fade mt-2 flex flex-wrap items-center gap-2 text-sm text-stone" role="status">
                  Picked up where you stopped, at {duration(resumed)}.
                  <button className="font-medium text-accent-strong underline underline-offset-2" onClick={() => { seek(0); setResumed(null); }}>Start over</button>
                  <button className="text-stone hover:text-ink" onClick={() => setResumed(null)} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
                </p>
              )}

              {justFinished && (
                <div className="motion-scale-in relative mt-4 overflow-hidden rounded-lg border border-success/30 bg-success/5 p-5" role="status">
                  <Celebrate />
                  <p className="flex items-center gap-2 font-medium text-success"><CheckCircle2 className="h-5 w-5" /> Lesson complete. Well done.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {res.next?.open ? <button className="btn btn-primary press" onClick={() => navigate(`/learn/lesson/${res.next!.lesson.id}`)}>Next: {res.next.lesson.title} <ArrowRight className="h-4 w-4" /></button> : <Link to="/learn" className="btn btn-primary">Back to home</Link>}
                    <button className="btn btn-outline" onClick={() => setTab('notes')}>Write a note</button>
                  </div>
                </div>
              )}

              <h1 className="mt-6 font-serif text-[1.9rem] font-medium leading-tight md:text-[2.2rem]">{lesson.title}</h1>
              <p className="mt-1 text-sm text-stone">{week.courseCode} · {minutesLabel(lesson.durationSec)}</p>

              {/* Tabs */}
              {!focus && (
                <div className="mt-5" data-tour="studio-tabs">
                  <div role="tablist" aria-label="Lesson sections" className="scrollbar-none -mx-3 flex gap-1 overflow-x-auto border-b border-line px-3">
                    {([['overview', 'Overview'], ['materials', 'Materials'], ['case', 'Case scenario'], ['transcript', 'Transcript'], ['notes', 'My notes'], ['discuss', `Discussion${res.threads ? ` (${res.threads})` : ''}`]] as const).map(([k, label]) => (
                      <button key={k} role="tab" id={`tab-${k}`} aria-selected={tab === k} aria-controls={`panel-${k}`} onClick={() => setTab(k)} className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${tab === k ? 'border-accent text-accent-strong' : 'border-transparent text-stone hover:text-ink'}`}>{label}</button>
                    ))}
                  </div>
                  <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="motion-fade py-5">
                    {tab === 'overview' && (
                      <div className="space-y-4">
                        <p className="text-ink/90">{lesson.summary}</p>
                        {lesson.objectives.length > 0 && <div><p className="font-medium">In this lesson you will</p><ul className="mt-2 space-y-1.5">{lesson.objectives.map((o) => <li key={o} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{o}</li>)}</ul></div>}
                      </div>
                    )}
                    {tab === 'materials' && (
                      <div className="space-y-5">
                        {lesson.materialsHtml ? <div className="prose-lesson" dangerouslySetInnerHTML={{ __html: sanitizeLessonHtml(lesson.materialsHtml) }} /> : <p className="text-stone">No notes for this lesson.</p>}
                        {res.resources.length > 0 && <ul className="space-y-2">{res.resources.map((r) => <li key={r.mediaId}><a href={r.url ?? '#'} target="_blank" rel="noopener" className="inline-flex items-center gap-2 font-medium text-accent-strong underline underline-offset-2"><FileText className="h-4 w-4" />{r.label || r.info?.filename}</a></li>)}</ul>}
                        {lesson.links.length > 0 && <div><p className="font-medium">Links</p><ul className="mt-2 space-y-1.5">{lesson.links.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-accent-strong underline underline-offset-2">{l.label}<ExternalLink className="h-3.5 w-3.5" /></a></li>)}</ul></div>}
                      </div>
                    )}
                    {tab === 'case' && (lesson.caseScenarioHtml ? <div className="prose-lesson rounded-lg border-l-4 border-copper bg-paper p-5" dangerouslySetInnerHTML={{ __html: sanitizeLessonHtml(lesson.caseScenarioHtml) }} /> : <p className="text-stone">No case scenario for this lesson.</p>)}
                    {tab === 'transcript' && (lesson.transcript ? <p className="max-w-prose whitespace-pre-line leading-relaxed text-ink/90">{lesson.transcript}</p> : <p className="text-stone">A transcript will be added soon.</p>)}
                    {tab === 'notes' && <Notes lessonId={lesson.id} initial={res.note} onSeek={seek} />}
                    {tab === 'discuss' && <Discussion lessonId={lesson.id} />}
                  </div>
                </div>
              )}
              {focus && <div className="mt-6"><Notes lessonId={lesson.id} initial={res.note} onSeek={seek} compact /></div>}

              {!focus && (
                <nav className="mt-6 grid grid-cols-1 gap-3 border-t border-line pt-5 sm:grid-cols-2" aria-label="Lesson navigation">
                  {res.prev ? <Link to={`/learn/lesson/${res.prev.lesson.id}`} className="press flex items-center gap-3 rounded-lg border border-line bg-paper p-4 hover:border-accent/40"><ChevronLeft className="h-5 w-5 text-stone" /><span className="min-w-0"><span className="block text-xs text-stone">Previous</span><span className="block truncate font-medium">{res.prev.lesson.title}</span></span></Link> : <span />}
                  {res.next && (res.next.open ? (
                    <Link to={`/learn/lesson/${res.next.lesson.id}`} className="press flex items-center justify-end gap-3 rounded-lg border border-line bg-paper p-4 text-right hover:border-accent/40"><span className="min-w-0"><span className="block text-xs text-stone">Next</span><span className="block truncate font-medium">{res.next.lesson.title}</span></span><ChevronRight className="h-5 w-5 text-stone" /></Link>
                  ) : (
                    <div className="flex items-center justify-end gap-3 rounded-lg border border-dashed border-line p-4 text-right text-stone"><span className="min-w-0"><span className="block text-xs">Next · opens {res.next.availableAt ? new Date(res.next.availableAt).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }) : 'later'}</span><span className="block truncate">{res.next.lesson.title}</span></span><Lock className="h-4 w-4" /></div>
                  ))}
                </nav>
              )}
              {allLessons.length > 0 && <p className="sr-only">Lesson {allLessons.findIndex((l) => l.lesson.id === lesson.id) + 1} of {allLessons.length}</p>}
            </div>
            {focus && <FocusTimer />}
          </div>
        </div>
      </div>
    </div>
  );
}

function BookmarkButton({ lessonId, note, getTime }: { lessonId: string; note: Loaded['note']; getTime: () => number }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    const t = getTime();
    const current = (await learn.lesson(lessonId).catch(() => null)) as Loaded | null;
    const n = current?.note ?? note;
    const marks: BM[] = [...(n?.bookmarks ?? []), { id: crypto.randomUUID(), atSec: t, label: '' }].sort((a, b) => a.atSec - b.atSec);
    await learn.saveNote(lessonId, n?.text ?? '', marks);
    setBusy(false);
    toast(`Bookmarked ${duration(t)}`);
  };
  return <button className="btn btn-outline btn-sm press" onClick={add} disabled={busy} data-tip="Save this moment to come back to"><BookmarkPlus className="h-4 w-4" /> Bookmark</button>;
}

function Notes({ lessonId, initial, onSeek, compact = false }: { lessonId: string; initial: Loaded['note']; onSeek: (t: number) => void; compact?: boolean }) {
  const live = useAcademy(() => learn.lesson(lessonId).then((r) => (r.locked ? null : r.note)), [lessonId]);
  const note = live.data !== undefined ? live.data : initial;
  const [text, setText] = useState(initial?.text ?? '');
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const dirty = useRef(false);
  useEffect(() => {
    if (!dirty.current) return;
    setState('saving');
    const t = setTimeout(async () => {
      try { await learn.saveNote(lessonId, text, note?.bookmarks ?? []); setState('saved'); dirty.current = false; } catch { setState('error'); }
    }, 700);
    return () => clearTimeout(t);
  }, [text, lessonId, note?.bookmarks]);
  const removeMark = async (id: string) => { await learn.saveNote(lessonId, text, (note?.bookmarks ?? []).filter((b) => b.id !== id)); };
  const label = async (id: string, value: string) => { await learn.saveNote(lessonId, text, (note?.bookmarks ?? []).map((b) => (b.id === id ? { ...b, label: value } : b))); };
  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between"><label htmlFor="lesson-note" className="font-medium">{compact ? 'Notes' : 'Private notes'}</label><span className="text-xs text-stone" aria-live="polite">{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : state === 'error' ? 'Couldn’t save. Your text is still here.' : 'Only you can see these'}</span></div>
        <textarea id="lesson-note" className="input mt-1.5 min-h-40 leading-relaxed" value={text} onChange={(e) => { dirty.current = true; setText(e.target.value); }} placeholder="Write what stood out, questions to ask, or ideas to try…" />
      </div>
      <div>
        <p className="flex items-center gap-2 font-medium"><Bookmark className="h-4 w-4 text-accent" /> Bookmarks</p>
        {note?.bookmarks.length ? (
          <ul className="mt-2 space-y-1.5">
            {note.bookmarks.map((b) => (
              <li key={b.id} className="flex items-center gap-2">
                <button className="rounded bg-accent/10 px-2 py-1 font-mono text-xs font-semibold text-accent-strong hover:bg-accent/20" onClick={() => onSeek(b.atSec)} aria-label={`Jump to ${duration(b.atSec)}`}>{duration(b.atSec)}</button>
                <input className="input min-h-0 flex-1 py-1 text-sm" defaultValue={b.label} placeholder="Add a label" onBlur={(e) => e.target.value !== b.label && label(b.id, e.target.value)} aria-label={`Label for bookmark at ${duration(b.atSec)}`} />
                <button className="rounded p-1.5 text-stone hover:bg-danger/10 hover:text-danger" onClick={() => removeMark(b.id)} aria-label="Remove bookmark"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        ) : <p className="mt-1 text-sm text-stone">Press Bookmark while watching to save a moment.</p>}
      </div>
    </div>
  );
}

function Discussion({ lessonId }: { lessonId: string }) {
  const list = useAcademy(() => learn.threads({ lessonId }), [lessonId]);
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const post = async () => {
    setBusy(true);
    try { await learn.postThread({ title, body, lessonId }); setTitle(''); setBody(''); toast('Question posted'); } catch (e) { toast(e instanceof Error ? e.message : 'Couldn’t post', 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-5">
      <Async state={list} empty={(l) => (l.length ? null : <p className="text-sm text-stone">No questions about this lesson yet. Be the first to ask.</p>)}>
        {(items) => (
          <ul className="space-y-2">
            {items.map((t) => (
              <li key={t.thread.id}><Link to={`/learn/community/${t.thread.id}`} className="press flex items-center gap-3 rounded-lg border border-line bg-paper p-3 hover:border-accent/40"><MessageSquare className="h-4 w-4 shrink-0 text-accent" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{t.thread.title}</span><span className="text-xs text-stone">{t.author?.name} · {t.replies} repl{t.replies === 1 ? 'y' : 'ies'} · <When at={t.thread.lastActivityAt} /></span></span>{t.thread.resolved && <Pill tone="success">Answered</Pill>}</Link></li>
            ))}
          </ul>
        )}
      </Async>
      <div className="rounded-lg border border-line bg-paper p-4">
        <p className="font-medium">Ask about this lesson</p>
        <input className="input mt-2" placeholder="Your question in a few words" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Question title" />
        <textarea className="input mt-2 min-h-24" placeholder="Add detail so others can help" value={body} onChange={(e) => setBody(e.target.value)} aria-label="Question details" />
        <button className="btn btn-primary press mt-2" onClick={post} disabled={busy || !title.trim() || !body.trim()}>{busy && <Spinner />} Post question</button>
      </div>
    </div>
  );
}

/** A calm study timer. Uses the clock, not ticks, so it stays right in background tabs. */
export function FocusTimer() {
  const { me } = useAcademySession();
  const focusMin = me?.preferences.focusMinutes ?? 25;
  const breakMin = me?.preferences.breakMinutes ?? 5;
  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(focusMin * 60);
  const [, force] = useState(0);
  const total = (phase === 'focus' ? focusMin : breakMin) * 60;
  useEffect(() => {
    if (!endsAt) return;
    const t = setInterval(() => {
      const left = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) {
        setEndsAt(null);
        if (phase === 'focus') { void writing.logFocus(focusMin); setPhase('break'); setRemaining(breakMin * 60); }
        else { setPhase('focus'); setRemaining(focusMin * 60); }
        force((n) => n + 1);
      }
    }, 500);
    return () => clearInterval(t);
  }, [endsAt, phase, focusMin, breakMin]);
  const running = endsAt !== null;
  const start = () => setEndsAt(Date.now() + remaining * 1000);
  const pause = () => { setEndsAt(null); };
  const reset = () => { setEndsAt(null); setPhase('focus'); setRemaining(focusMin * 60); };
  const r = 54; const c = 2 * Math.PI * r; const pct = 1 - remaining / total;
  return (
    <aside className="h-fit rounded-lg border border-line bg-paper p-5 lg:sticky lg:top-20" aria-label="Focus timer" data-tour="focus-timer">
      <p className="flex items-center gap-2 text-sm font-semibold"><Timer className="h-4 w-4 text-accent" /> {phase === 'focus' ? 'Focus' : 'Break'}</p>
      <div className="relative mx-auto mt-4 grid h-36 w-36 place-items-center">
        <svg className="absolute inset-0 -rotate-90" viewBox="0 0 120 120" aria-hidden>
          <circle cx="60" cy="60" r={r} fill="none" stroke="rgb(var(--accent) / 0.12)" strokeWidth="6" />
          <circle cx="60" cy="60" r={r} fill="none" stroke={phase === 'focus' ? 'rgb(var(--accent))' : 'rgb(var(--copper))'} strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="transition-[stroke-dashoffset] duration-500 ease-linear" />
        </svg>
        <span className="font-serif text-4xl tabular-nums" role="timer" aria-live="off">{duration(remaining)}</span>
      </div>
      <p className="mt-2 text-center text-xs text-stone">{phase === 'focus' ? `${focusMin} minutes of focus, then a ${breakMin}-minute break.` : 'Stand up, stretch, drink water.'}</p>
      <div className="mt-4 flex justify-center gap-2">
        {running ? <button className="btn btn-dark press" onClick={pause}><Pause className="h-4 w-4" /> Pause</button> : <button className="btn btn-primary press" onClick={start}><Play className="h-4 w-4" /> {remaining < total ? 'Resume' : 'Start'}</button>}
        <button className="btn btn-outline press" onClick={reset} aria-label="Reset timer"><RotateCcw className="h-4 w-4" /></button>
      </div>
      <p className="mt-3 text-center text-[0.7rem] text-stone">The timer never pauses your lesson.</p>
    </aside>
  );
}
