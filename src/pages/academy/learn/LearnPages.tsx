import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { NextLiveCard } from './LivePages';
import { ArrowRight, PlayCircle, CheckCircle2, Lock, Clock, Sparkles, Megaphone, MessageSquareQuote, CalendarClock, Headphones, Bell, Moon, Award, Check, ChevronRight, PenLine, Target, Download, ShieldCheck, NotebookPen, Bookmark } from 'lucide-react';
import { learn, inbox, catalog, session, roadmap, enrol, isPractice } from '@/features/academy/api';
import { useAcademy, useAcademySession, Async, PageTitle, Card, SectionHeading, Empty, Pill, ProgressBar, Ring, When, Field, Spinner, LockedNotice } from '@/features/academy/ui';
import { formatDay, formatWhen, relative, minutesLabel, duration, money } from '@/features/academy/rules';
import { userMessage, AppError } from '@/lib/data/errors';
import { useToast } from '@/components/ui/Toast';
import { PageTour } from '@/features/onboarding/PageTour';
import { Celebrate } from '../AuthPages';
import { CohortCard } from '../PublicPages';
import type { NotificationKind } from '@/features/academy/types';

export const STATE_LABEL: Record<string, { label: string; tone: 'neutral' | 'accent' | 'gold' | 'success' | 'warn' | 'danger' }> = {
  todo: { label: 'To do', tone: 'neutral' }, overdue: { label: 'Overdue', tone: 'danger' }, submitted: { label: 'Handed in', tone: 'accent' },
  needs_revision: { label: 'Revision requested', tone: 'warn' }, complete: { label: 'Complete', tone: 'success' },
};

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

// ---------------------------------------------------------------- Not enrolled
function NotEnrolled() {
  const offers = useAcademy(() => catalog.openCohorts());
  const mine = useAcademy(() => enrol.mine());
  const pending = mine.data?.find((m) => m.enrolment.status === 'pending_payment');
  const revoked = mine.data?.find((m) => m.enrolment.status === 'revoked');
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle eyebrow="Welcome" title="You’re not in a cohort yet" intro="Choose a cohort to unlock the lessons, workbook, assignments and class community." />
      {revoked && <div className="mb-6 rounded-lg border border-danger/20 bg-danger/5 p-4 text-sm">Your access to {revoked.cohort.name} was removed. Contact the academy if you think this is a mistake.</div>}
      {pending && (
        <Card className="mb-6 p-5">
          <p className="font-medium">Finish your enrolment in {pending.cohort.name}</p>
          <p className="mt-1 text-sm text-stone">Your payment hasn’t been confirmed yet.</p>
          <Link className="btn btn-primary press mt-4" to={pending.enrolment.paymentId ? `/enrol/${pending.cohort.id}/pay/${pending.enrolment.paymentId}` : `/enrol/${pending.cohort.id}`}>Continue to payment <ArrowRight className="h-4 w-4" /></Link>
        </Card>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{offers.data?.map((o) => <CohortCard key={o.cohort.id} offer={o} />)}</div>
    </div>
  );
}

// ---------------------------------------------------------------- Home
export function LearnHome() {
  const { me } = useAcademySession();
  const data = useAcademy(() => learn.home());
  const focus = useAcademy(() => import('@/features/academy/api').then((m) => m.writing.focusMinutesThisWeek()).catch(() => 0));
  return (
    <Async state={data} rows={5}>
      {(h) => {
        if (!h) return <NotEnrolled />;
        if (h.state === 'expired') return (
          <div className="mx-auto max-w-2xl">
            <LockedNotice title="Your cohort has ended" message="The lessons and workbook are now closed. Your certificate, notes and writing drafts are still yours." action={<div className="flex flex-wrap justify-center gap-2"><Link to="/learn/progress" className="btn btn-primary">See your progress</Link><Link to="/learn/certificate" className="btn btn-outline">Certificate</Link><Link to="/courses" className="btn btn-outline">Join another cohort</Link></div>} />
          </div>
        );
        const first = me?.name.split(' ')[0] ?? '';
        return (
          <div className="space-y-6">
            <PageTour id="learn-home" />
            <div className="flex flex-col gap-1">
              <p className="text-sm text-stone">{h.cohort.name} · {h.state === 'upcoming' ? `starts ${formatDay(h.cohort.startDate)}` : `week ${Math.min(h.weekNow, h.totalWeeks)} of ${h.totalWeeks}`}</p>
              <h1 className="font-serif text-[2.2rem] font-medium leading-tight">{greeting()}, {first}.</h1>
            </div>

            <NextLiveCard />

            {h.state === 'upcoming' ? (
              <Card className="on-dark overflow-hidden bg-obsidian p-7 text-ivory">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-copper">Starting soon</p>
                <p className="mt-2 font-serif text-3xl">Your first week opens {formatWhen(new Date(new Date(h.cohort.startDate + 'T07:00:00Z')), false)}</p>
                <p className="mt-2 text-mist">Get ready: read the workbook introduction and introduce yourself to the class.</p>
                <div className="mt-5 flex flex-wrap gap-2"><Link to="/learn/community" className="btn bg-copper text-obsidian hover:bg-[#e2c35a]">Say hello to the class</Link><Link to="/learn/settings" className="btn border border-white/20 text-ivory hover:bg-white/5">Set your preferences</Link></div>
              </Card>
            ) : h.resume ? (
              <Link to={`/learn/lesson/${h.resume.lesson.id}`} className="on-dark lift group relative block overflow-hidden rounded-lg bg-obsidian p-6 text-ivory md:p-8" data-tour="continue">
                <div aria-hidden className="absolute inset-0 bg-[radial-gradient(30rem_16rem_at_100%_0%,rgb(106_61_154/0.55),transparent)]" />
                <div className="relative flex flex-col gap-5 md:flex-row md:items-center">
                  <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-copper text-obsidian transition-transform duration-200 group-hover:scale-105"><PlayCircle className="h-8 w-8" aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-copper">{h.resume.positionSec > 5 ? 'Continue where you stopped' : 'Up next'}</p>
                    <p className="mt-1 font-serif text-2xl leading-snug md:text-3xl">{h.resume.lesson.title}</p>
                    <p className="mt-1 text-sm text-mist">Week {h.resume.week.index} · {h.resume.week.title}{h.resume.positionSec > 5 ? ` · from ${duration(h.resume.positionSec)}` : ''}</p>
                  </div>
                  <span className="btn bg-copper text-obsidian group-hover:bg-[#e2c35a]">{h.resume.positionSec > 5 ? 'Resume' : 'Start'} <ArrowRight className="h-4 w-4" /></span>
                </div>
              </Link>
            ) : (
              <Card className="p-6"><p className="flex items-center gap-2 font-medium"><CheckCircle2 className="h-5 w-5 text-success" /> You’re all caught up.</p><p className="mt-1 text-sm text-stone">Next week’s lessons open soon. Try this week’s writing prompt while you wait.</p></Card>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <div className="space-y-6">
                <Card className="p-5" data-tour="this-week">
                  <SectionHeading action={<Link to="/learn/course" className="text-sm font-medium text-accent-strong hover:underline">Whole course</Link>}>This week</SectionHeading>
                  {h.newThisWeek.length ? (
                    <ul className="divide-y divide-line">
                      {h.newThisWeek.map((l) => (
                        <li key={l.lesson.id}>
                          <Link to={`/learn/lesson/${l.lesson.id}`} className="flex items-center gap-3 py-3 hover:text-accent-strong">
                            {l.complete ? <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-label="Done" /> : <PlayCircle className="h-5 w-5 shrink-0 text-accent" aria-hidden />}
                            <span className="min-w-0 flex-1 truncate">{l.lesson.title}</span>
                            <span className="text-xs text-stone">{minutesLabel(l.lesson.durationSec)}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="text-sm text-stone">Lessons appear here when the week opens.</p>}
                </Card>

                <Card className="p-5" data-tour="due">
                  <SectionHeading action={<Link to="/learn/assignments" className="text-sm font-medium text-accent-strong hover:underline">All assignments</Link>}>Coming up</SectionHeading>
                  {h.due.length ? (
                    <ul className="space-y-2">
                      {h.due.map(({ assignment: a, state }) => (
                        <li key={a.id}>
                          <Link to={`/learn/assignments/${a.id}`} className="press flex items-center gap-3 rounded-md border border-line p-3 hover:border-accent/40">
                            <CalendarClock className="h-5 w-5 shrink-0 text-accent" aria-hidden />
                            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.title}</span><span className="text-xs text-stone">Due {formatWhen(a.dueAt)} · {relative(a.dueAt)}</span></span>
                            <Pill tone={STATE_LABEL[state].tone}>{STATE_LABEL[state].label}</Pill>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="text-sm text-stone">Nothing due right now. Nice work.</p>}
                </Card>

                {h.feedback.length > 0 && (
                  <Card className="p-5">
                    <SectionHeading>Latest feedback</SectionHeading>
                    <ul className="space-y-3">
                      {h.feedback.map(({ assignment: a, latest }) => (
                        <li key={a.id} className="rounded-md bg-ivory p-4">
                          <p className="flex items-center gap-2 text-sm font-medium"><MessageSquareQuote className="h-4 w-4 text-accent" />{a.title}</p>
                          <div className="prose-lesson mt-2 line-clamp-3 text-sm" dangerouslySetInnerHTML={{ __html: latest!.feedback!.html }} />
                          <Link to={`/learn/assignments/${a.id}`} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-accent-strong hover:underline">Read it <ChevronRight className="h-4 w-4" /></Link>
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}
              </div>

              <div className="space-y-6">
                <Card className="flex items-center gap-5 p-5" data-tour="progress">
                  <Ring value={h.completed} max={h.totalLessons} label="Lessons finished" />
                  <div>
                    <p className="font-serif text-xl">{h.completed} of {h.totalLessons} lessons</p>
                    <p className="text-sm text-stone">{focus.data ? `${focus.data} minutes of focused study this week.` : 'Every lesson you finish moves you forward.'}</p>
                    <Link to="/learn/progress" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-accent-strong hover:underline">Your roadmap <ChevronRight className="h-4 w-4" /></Link>
                  </div>
                </Card>
                {h.prompt && (
                  <Card className="border-copper/40 bg-gradient-to-br from-paper to-copper/10 p-5" data-tour="prompt">
                    <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#6B5310]"><Sparkles className="h-4 w-4" /> Writing prompt · week {h.prompt.weekIndex}</p>
                    <p className="mt-3 font-serif text-xl leading-snug">{h.prompt.text}</p>
                    <Link to={`/learn/writing?prompt=${h.prompt.id}`} className="btn btn-outline press mt-4 bg-paper"><PenLine className="h-4 w-4" /> Write now</Link>
                  </Card>
                )}
                {h.announcements.map((a) => (
                  <Card key={a.id} className="p-5">
                    <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-accent"><Megaphone className="h-4 w-4" /> Announcement</p>
                    <p className="mt-2 font-medium">{a.title}</p>
                    <p className="mt-1 line-clamp-3 text-sm text-stone">{a.body}</p>
                    <p className="mt-2 text-xs text-stone"><When at={a.createdAt} /></p>
                  </Card>
                ))}
              </div>
            </div>
          </div>
        );
      }}
    </Async>
  );
}

// ---------------------------------------------------------------- Course
export function CoursePage() {
  const data = useAcademy(() => learn.course());
  const ctx = useAcademy(() => learn.context());
  const [openWeeks, setOpenWeeks] = useState<Set<number> | null>(null);
  return (
    <>
      <PageTitle eyebrow="My course" title="Twelve weeks, one step at a time" intro={ctx.data ? `${ctx.data.cohort.name}. A new week opens every week.` : undefined} />
      <PageTour id="learn-course" />
      <Async state={data} empty={(w) => (w.length ? null : <Empty title="No lessons yet" body="Lessons appear here when Esther publishes them." />)}>
        {(weeks) => {
          const current = weeks.filter((w) => w.lessons.some((l) => l.open)).at(-1)?.week.index ?? 1;
          const isOpen = (i: number) => (openWeeks ? openWeeks.has(i) : i === current);
          const toggle = (i: number) => setOpenWeeks((s) => { const n = new Set(s ?? [current]); if (n.has(i)) n.delete(i); else n.add(i); return n; });
          return (
            <ol className="space-y-3" data-tour="weeks">
              {weeks.map(({ week, lessons, releaseAt }) => {
                const done = lessons.filter((l) => l.complete).length;
                const unlocked = lessons.some((l) => l.open);
                return (
                  <li key={week.id}>
                    <Card className={`overflow-hidden ${week.index === current ? 'ring-2 ring-accent/30' : ''}`}>
                      <h2>
                        <button className="flex w-full items-center gap-4 p-4 text-left hover:bg-ink/[0.02] md:p-5" aria-expanded={isOpen(week.index)} onClick={() => toggle(week.index)}>
                          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full font-serif text-lg tabular-nums ${done === lessons.length && lessons.length ? 'bg-success text-white' : unlocked ? 'bg-accent text-white' : 'bg-ink/[0.06] text-stone'}`}>
                            {done === lessons.length && lessons.length ? <Check className="h-5 w-5" /> : unlocked ? week.index : <Lock className="h-4 w-4" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-medium text-stone">Week {week.index} · {week.courseCode}{week.index === current ? ' · this week' : ''}</span>
                            <span className="block font-serif text-lg leading-snug">{week.title}</span>
                            <span className="mt-0.5 block text-xs text-stone">{unlocked ? `${done} of ${lessons.length} done` : `Opens ${formatWhen(releaseAt)}`}{week.workDue ? ` · Work due: ${week.workDue}` : ''}</span>
                          </span>
                          <ChevronRight className={`h-5 w-5 shrink-0 text-stone transition-transform duration-200 ${isOpen(week.index) ? 'rotate-90' : ''}`} aria-hidden />
                        </button>
                      </h2>
                      {isOpen(week.index) && (
                        <ul className="motion-fade divide-y divide-line border-t border-line">
                          {lessons.map((l) => (
                            <li key={l.lesson.id}>
                              {l.open ? (
                                <Link to={`/learn/lesson/${l.lesson.id}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-accent/[0.04]">
                                  {l.complete ? <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-label="Done" /> : <PlayCircle className="h-5 w-5 shrink-0 text-accent" aria-hidden />}
                                  <span className="min-w-0 flex-1"><span className="block">{l.lesson.title}</span>{l.positionSec > 5 && !l.complete && <span className="text-xs text-stone">Stopped at {duration(l.positionSec)}</span>}</span>
                                  <span className="flex items-center gap-1 text-xs text-stone"><Clock className="h-3.5 w-3.5" />{minutesLabel(l.lesson.durationSec)}</span>
                                </Link>
                              ) : (
                                <div className="flex items-center gap-3 px-5 py-3.5 text-stone" aria-disabled>
                                  <Lock className="h-4 w-4 shrink-0" aria-hidden />
                                  <span className="min-w-0 flex-1">{l.lesson.title}</span>
                                  <span className="text-xs">{l.availableAt ? `Opens ${formatWhen(l.availableAt, false)}` : 'Closed'}</span>
                                </div>
                              )}
                            </li>
                          ))}
                          {!lessons.length && <li className="px-5 py-4 text-sm text-stone">Lessons for this week are being prepared.</li>}
                        </ul>
                      )}
                    </Card>
                  </li>
                );
              })}
            </ol>
          );
        }}
      </Async>
    </>
  );
}

// ---------------------------------------------------------------- Onboarding
const GOALS = ['Get my first paying client', 'Grow my own brand', 'Write with confidence', 'Manage social media for a business', 'Change careers', 'Build a portfolio'];
export function Welcome() {
  const { me, refresh } = useAcademySession();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [goals, setGoals] = useState<string[]>(me?.goals ?? []);
  const [own, setOwn] = useState('');
  const [prefs, setPrefs] = useState({ dataSaver: me?.preferences.dataSaver ?? false, reducedMotion: me?.preferences.reducedMotion ?? false, quietHours: me?.preferences.quietHours ?? true });
  const [busy, setBusy] = useState(false);
  const finish = async () => {
    setBusy(true);
    await session.completeOnboarding([...goals, ...(own.trim() ? [own.trim()] : [])], prefs);
    await refresh();
    navigate('/learn', { replace: true });
  };
  const steps: ReactNode[] = [
    <div key="0" className="motion-fade-up">
      <h1 className="font-serif text-4xl font-medium leading-tight">Welcome, {me?.name.split(' ')[0]}.</h1>
      <p className="mt-3 text-lg text-stone">Here’s how the academy works. It takes a minute.</p>
      <ul className="mt-6 space-y-4">
        {[
          [PlayCircle, 'A new week opens every week', 'Watch the recorded lessons any time that week. They pick up where you stopped.'],
          [Headphones, 'Short on data?', 'Switch to the audio version of any lesson. It uses far less data.'],
          [CalendarClock, 'Hand in assignments', 'Upload your document or paste a Google Docs link. Esther’s feedback appears with it.'],
          [Bell, 'Help is close', 'Ask on the class board, chat with your class, or message Esther privately.'],
          [ShieldCheck, 'Access lasts the cohort', 'Lessons can’t be downloaded and close when the cohort ends. Your notes and drafts stay yours.'],
        ].map(([Icon, t, d]) => { const I = Icon as typeof PlayCircle; return <li key={t as string} className="flex gap-4"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><I className="h-5 w-5" /></span><span><span className="block font-medium">{t as string}</span><span className="text-sm text-stone">{d as string}</span></span></li>; })}
      </ul>
    </div>,
    <div key="1" className="motion-fade-up">
      <h1 className="font-serif text-4xl font-medium leading-tight">What do you want from this programme?</h1>
      <p className="mt-3 text-stone">Pick any that fit. They appear on your roadmap to keep you going.</p>
      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Goals">
        {GOALS.map((g) => {
          const on = goals.includes(g);
          return <button key={g} type="button" aria-pressed={on} onClick={() => setGoals((s) => (on ? s.filter((x) => x !== g) : [...s, g]))} className={`press rounded-full border px-4 py-2 text-sm ${on ? 'border-accent bg-accent text-white' : 'border-line bg-paper hover:border-accent/50'}`}>{on && <Check className="-ml-1 mr-1 inline h-4 w-4" />}{g}</button>;
        })}
      </div>
      <div className="mt-5"><Field label="Or in your own words" id="own-goal"><input id="own-goal" className="input" value={own} onChange={(e) => setOwn(e.target.value)} placeholder="For example: launch my writing services by June" /></Field></div>
    </div>,
    <div key="2" className="motion-fade-up">
      <h1 className="font-serif text-4xl font-medium leading-tight">Set up your learning space</h1>
      <p className="mt-3 text-stone">You can change these any time in Settings.</p>
      <div className="mt-6 space-y-3">
        <Toggle label="Data Saver" description="Play lessons as audio by default and load fewer images." on={prefs.dataSaver} onChange={(v) => setPrefs((p) => ({ ...p, dataSaver: v }))} icon={Headphones} />
        <Toggle label="Quiet hours" description="No reminders between 9pm and 7am." on={prefs.quietHours} onChange={(v) => setPrefs((p) => ({ ...p, quietHours: v }))} icon={Moon} />
        <Toggle label="Reduce motion" description="Turn off animations across the academy." on={prefs.reducedMotion} onChange={(v) => setPrefs((p) => ({ ...p, reducedMotion: v }))} icon={Sparkles} />
      </div>
    </div>,
  ];
  return (
    <div className="mx-auto max-w-xl py-4">
      <div className="mb-8 flex gap-1.5" aria-label={`Step ${step + 1} of 3`}>{[0, 1, 2].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i <= step ? 'bg-accent' : 'bg-ink/10'}`} />)}</div>
      {steps[step]}
      <div className="mt-8 flex items-center justify-between">
        {step > 0 ? <button className="btn btn-ghost" onClick={() => setStep(step - 1)}>Back</button> : <button className="btn btn-ghost" onClick={finish}>Skip for now</button>}
        {step < 2 ? <button className="btn btn-primary press" onClick={() => setStep(step + 1)}>Continue <ArrowRight className="h-4 w-4" /></button> : <button className="btn btn-primary press" onClick={finish} disabled={busy}>{busy ? <Spinner /> : null} Go to my dashboard</button>}
      </div>
    </div>
  );
}

export function Toggle({ label, description, on, onChange, icon: Icon }: { label: string; description?: string; on: boolean; onChange: (v: boolean) => void; icon?: typeof Bell }) {
  const id = `t-${label.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <div className="flex items-center gap-4 rounded-lg border border-line bg-paper p-4">
      {Icon && <Icon className="h-5 w-5 shrink-0 text-accent" aria-hidden />}
      <div className="min-w-0 flex-1"><label htmlFor={id} className="font-medium">{label}</label>{description && <p className="text-sm text-stone" id={`${id}-d`}>{description}</p>}</div>
      <button type="button" id={id} role="switch" aria-checked={on} aria-describedby={description ? `${id}-d` : undefined} onClick={() => onChange(!on)} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 ${on ? 'bg-accent' : 'bg-ink/20'}`}>
        <span aria-hidden className={`absolute left-0 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${on ? 'translate-x-6' : 'translate-x-1'}`} />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- Notifications & announcements
const KIND_ICON: Record<NotificationKind, typeof Bell> = { lesson: PlayCircle, deadline: CalendarClock, feedback: MessageSquareQuote, announcement: Megaphone, community: Bell, message: Bell, enrolment: Award };
export function NotificationsPage() {
  const list = useAcademy(() => inbox.notifications());
  const navigate = useNavigate();
  const open = async (id: string, link: string) => { await inbox.markRead([id]); navigate(link); };
  return (
    <>
      <PageTitle title="Notifications" actions={<button className="btn btn-outline btn-sm" onClick={() => inbox.markRead('all')}>Mark all as read</button>} />
      <Async state={list} empty={(l) => (l.length ? null : <Empty icon={Bell} title="You’re all caught up" body="New lessons, feedback and messages show up here." />)}>
        {(items) => (
          <ul className="space-y-2 motion-stagger">
            {items.map((n) => {
              const Icon = KIND_ICON[n.kind] ?? Bell;
              return (
                <li key={n.id}>
                  <button onClick={() => open(n.id, n.link)} className={`press flex w-full items-start gap-3 rounded-lg border p-4 text-left ${n.readAt ? 'border-line bg-paper' : 'border-accent/30 bg-accent/[0.04]'}`}>
                    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
                    <span className="min-w-0 flex-1"><span className="block font-medium">{n.title}</span><span className="block text-sm text-stone">{n.body}</span><span className="mt-1 block text-xs text-stone"><When at={n.createdAt} /></span></span>
                    {!n.readAt && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-copper" aria-label="Unread" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Async>
    </>
  );
}

export function AnnouncementsPage() {
  const list = useAcademy(() => inbox.announcements());
  return (
    <>
      <PageTitle eyebrow="From Esther" title="Announcements" />
      <Async state={list} empty={(l) => (l.length ? null : <Empty icon={Megaphone} title="No announcements yet" />)}>
        {(items) => (
          <ul className="space-y-4 motion-stagger">
            {items.map((a) => (
              <Card as="li" key={a.id} className="p-6">
                <div className="flex flex-wrap items-center gap-2">{a.pinned && <Pill tone="gold">Pinned</Pill>}<span className="text-xs text-stone">{a.authorName} · <When at={a.createdAt} /></span></div>
                <h2 className="mt-2 font-serif text-2xl">{a.title}</h2>
                <p className="mt-2 whitespace-pre-line text-ink/90">{a.body}</p>
              </Card>
            ))}
          </ul>
        )}
      </Async>
    </>
  );
}

// ---------------------------------------------------------------- Settings
export function SettingsPage() {
  const { me, refresh } = useAcademySession();
  const toast = useToast();
  const [profile, setProfile] = useState({ name: me?.name ?? '', phone: me?.phone ?? '', headline: me?.headline ?? '' });
  const [pw, setPw] = useState({ current: '', next: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  if (!me) return null;
  const p = me.preferences;
  const setPref = async (patch: Parameters<typeof session.updatePreferences>[0]) => { await session.updatePreferences(patch); await refresh(); toast('Saved'); };
  const saveProfile = async () => {
    setBusy('profile'); setErrors({});
    try { await session.updateProfile(profile); await refresh(); toast('Profile saved'); } catch (e) { if (e instanceof AppError && e.fields) setErrors(e.fields); toast(userMessage(e), 'error'); } finally { setBusy(''); }
  };
  const savePw = async () => {
    setBusy('pw'); setErrors({});
    try { await session.changePassword(pw.current, pw.next); setPw({ current: '', next: '' }); toast('Password changed'); } catch (e) { if (e instanceof AppError && e.fields) setErrors(e.fields); else toast(userMessage(e), 'error'); } finally { setBusy(''); }
  };
  return (
    <div className="max-w-3xl">
      <PageTitle title="Settings" />
      <div className="space-y-8">
        <Card className="p-6">
          <SectionHeading>Your profile</SectionHeading>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Full name" id="s-name" error={errors.name}><input id="s-name" className="input" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></Field>
            <Field label="WhatsApp number" id="s-phone"><input id="s-phone" type="tel" className="input" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></Field>
            <div className="sm:col-span-2"><Field label="A line about you" id="s-head" hint="Shown to your classmates next to your posts."><input id="s-head" className="input" value={profile.headline} onChange={(e) => setProfile({ ...profile, headline: e.target.value })} maxLength={80} /></Field></div>
          </div>
          <button className="btn btn-primary press mt-4" onClick={saveProfile} disabled={busy === 'profile'}>{busy === 'profile' && <Spinner />} Save profile</button>
        </Card>
        <section aria-labelledby="pref-h">
          <SectionHeading id="pref-h">Learning preferences</SectionHeading>
          <div className="space-y-3">
            <Toggle label="Data Saver" description="Lessons start in audio mode and images load only when you ask." on={p.dataSaver} onChange={(v) => setPref({ dataSaver: v })} icon={Headphones} />
            <Toggle label="Reduce motion" description="Turn off animations." on={p.reducedMotion} onChange={(v) => setPref({ reducedMotion: v })} icon={Sparkles} />
            <Toggle label="Quiet hours" description="No reminders between 9pm and 7am." on={p.quietHours} onChange={(v) => setPref({ quietHours: v })} icon={Moon} />
          </div>
        </section>
        <section aria-labelledby="notif-h">
          <SectionHeading id="notif-h">Tell me about</SectionHeading>
          <div className="space-y-3">
            {([['lessons', 'New lessons'], ['deadlines', 'Upcoming deadlines'], ['feedback', 'Feedback on my work'], ['announcements', 'Announcements'], ['community', 'Replies to my posts']] as const).map(([k, label]) => (
              <Toggle key={k} label={label} on={p.notify[k]} onChange={(v) => setPref({ notify: { ...p.notify, [k]: v } })} />
            ))}
          </div>
        </section>
        <Card className="p-6">
          <SectionHeading>Password</SectionHeading>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Current password" id="s-cur" error={errors.current}><input id="s-cur" type="password" className="input" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" /></Field>
            <Field label="New password" id="s-new" error={errors.next} hint="At least 12 characters."><input id="s-new" type="password" className="input" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" /></Field>
          </div>
          <button className="btn btn-outline press mt-4" onClick={savePw} disabled={busy === 'pw' || !pw.current || !pw.next}>Change password</button>
        </Card>
        {isPractice && (
          <Card className="border-copper/40 p-6">
            <SectionHeading>Practice mode</SectionHeading>
            <p className="text-sm text-stone">Start the practice academy again with fresh sample content. This only affects this browser.</p>
            <button className="btn btn-outline mt-3" onClick={async () => { await session.resetPracticeData(); window.location.href = '/login'; }}>Reset practice data</button>
          </Card>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Progress roadmap
export function ProgressPage() {
  const data = useAcademy(() => roadmap.mine());
  return (
    <Async state={data} rows={5}>
      {(r) => !r ? <NotEnrolled /> : (
        <>
          <PageTitle eyebrow="My progress" title="Your transformation roadmap" intro="Every week you finish brings your goals closer." />
          {r.goals.length > 0 && (
            <Card className="mb-6 p-5">
              <p className="flex items-center gap-2 text-sm font-semibold text-accent"><Target className="h-4 w-4" /> Your goals</p>
              <ul className="mt-2 flex flex-wrap gap-2">{r.goals.map((g) => <li key={g}><Pill tone="accent">{g}</Pill></li>)}</ul>
            </Card>
          )}
          <ol className="relative space-y-4 border-l-2 border-accent/15 pl-6 md:pl-8" data-tour="roadmap">
            {r.weeks.map((w) => {
              const complete = w.lessons > 0 && w.done === w.lessons && w.work.every((x) => x.state === 'complete' || x.state === 'submitted');
              const now = w.week.index === Math.min(r.weekNow, r.weeks.length);
              return (
                <li key={w.week.id} className="relative">
                  <span className={`absolute -left-[2.15rem] top-4 grid h-6 w-6 place-items-center rounded-full ring-4 ring-ivory md:-left-[2.65rem] ${complete ? 'bg-success text-white' : now ? 'bg-copper text-obsidian' : w.open ? 'bg-accent text-white' : 'bg-line text-stone'}`} aria-hidden>{complete ? <Check className="h-3.5 w-3.5" /> : <span className="text-[0.65rem] font-bold">{w.week.index}</span>}</span>
                  <Card className={`p-4 md:p-5 ${now ? 'ring-2 ring-copper/50' : ''}`}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-serif text-lg">Week {w.week.index}: {w.week.title}</p>
                      <span className="text-xs text-stone">{w.open ? `${w.done}/${w.lessons} lessons` : `Opens ${formatWhen(w.releaseAt, false)}`}</span>
                    </div>
                    {w.open && <ProgressBar className="mt-3" value={w.done} max={w.lessons || 1} label={`Week ${w.week.index} lessons`} />}
                    {w.work.length > 0 && <ul className="mt-3 flex flex-wrap gap-2">{w.work.map((x) => <li key={x.assignment.id}><Link to={`/learn/assignments/${x.assignment.id}`}><Pill tone={STATE_LABEL[x.state].tone}>{x.assignment.title}: {STATE_LABEL[x.state].label}</Pill></Link></li>)}</ul>}
                  </Card>
                </li>
              );
            })}
          </ol>
          <Card className="mt-8 p-6">
            <SectionHeading>Certificate</SectionHeading>
            {r.certificate ? <p className="flex items-center gap-2 text-success"><Award className="h-5 w-5" /> Your certificate is ready. <Link to="/learn/certificate" className="font-medium underline">View it</Link></p> : (
              <>
                <p className="text-sm text-stone">{r.rules}</p>
                {r.eligibility.missing.length > 0 && <ul className="mt-3 space-y-1 text-sm">{r.eligibility.missing.map((m) => <li key={m} className="flex gap-2"><Clock className="mt-0.5 h-4 w-4 text-stone" />{m}</li>)}</ul>}
              </>
            )}
          </Card>
        </>
      )}
    </Async>
  );
}

// ---------------------------------------------------------------- Certificate
export function CertificatePage() {
  const data = useAcademy(() => roadmap.mine());
  return (
    <Async state={data}>
      {(r) => !r ? <NotEnrolled /> : !r.certificate ? (
        <LockedNotice title="Your certificate isn’t ready yet" message={`${r.rules} Esther issues certificates once the requirements are met.`} action={<Link to="/learn/progress" className="btn btn-primary">See what’s left</Link>} />
      ) : (
        <div className="mx-auto max-w-3xl">
          <PageTitle title="Your certificate" actions={<button className="btn btn-outline" onClick={() => window.print()}><Download className="h-4 w-4" /> Print or save as PDF</button>} />
          <div className="relative overflow-hidden rounded-lg bg-paper p-10 text-center shadow-cover ring-1 ring-copper/40 print:shadow-none">
            <Celebrate />
            <div className="pointer-events-none absolute inset-3 rounded border-2 border-copper/50" aria-hidden />
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-accent">The Endowed Academy</p>
            <p className="mt-6 font-serif text-lg italic text-stone">This certifies that</p>
            <p className="mt-2 font-serif text-5xl text-ink">{r.me.name}</p>
            <p className="mt-4 text-stone">has completed</p>
            <p className="mt-1 font-serif text-2xl">{r.cohort.name.replace(/\s*\(sample dates\)/, '')}: The Digital Media Class</p>
            <p className="mt-6 text-sm text-stone">Issued {new Date(r.certificate.issuedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })} · Code <span className="font-mono">{r.certificate.code}</span></p>
            <p className="mt-1 text-xs text-stone">Check it at {window.location.origin}/verify/{r.certificate.code}</p>
            <p className="mt-6 text-xs text-stone">Placeholder design. Esther’s certificate template replaces this.</p>
          </div>
        </div>
      )}
    </Async>
  );
}

// ---------------------------------------------------------------- Notes
export function NotesPage() {
  const data = useAcademy(() => learn.allNotes());
  return (
    <>
      <PageTitle eyebrow="My notes" title="Everything you noted" intro="Private to you. Notes stay yours even after the cohort ends." />
      <Async state={data} empty={(l) => (l.length ? null : <Empty icon={NotebookPen} title="No notes yet" body="Open any lesson and use the Notes tab, or bookmark a moment in the video." />)}>
        {(items) => (
          <ul className="space-y-3">
            {items.map(({ note, lesson }) => (
              <Card as="li" key={note.id} className="p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  {lesson ? <Link to={`/learn/lesson/${lesson.id}`} className="font-serif text-lg hover:text-accent-strong">{lesson.title}</Link> : <span className="font-serif text-lg">A past lesson</span>}
                  <span className="text-xs text-stone">Updated <When at={note.updatedAt} /></span>
                </div>
                {note.text && <p className="mt-2 whitespace-pre-line text-sm">{note.text}</p>}
                {note.bookmarks.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2">{note.bookmarks.map((b) => <li key={b.id}><Link to={`/learn/lesson/${note.lessonId}?t=${Math.floor(b.atSec)}`} className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-3 py-1 text-xs font-medium text-accent-strong"><Bookmark className="h-3 w-3" />{duration(b.atSec)} {b.label}</Link></li>)}</ul>
                )}
              </Card>
            ))}
          </ul>
        )}
      </Async>
    </>
  );
}

export { money };
