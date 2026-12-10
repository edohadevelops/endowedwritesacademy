import { useEffect, useState } from 'react';
import { Video, CalendarPlus, Film, Clock } from 'lucide-react';
import { learn } from '@/features/academy/api';
import { useAcademy, Async, PageTitle, Card, Empty, SectionHeading, Pill } from '@/features/academy/ui';
import { formatWhen, relative } from '@/features/academy/rules';
import type { LiveSession } from '@/features/academy/types';

const OPENS_BEFORE_MS = 15 * 60_000;

/** "upcoming" until 15 minutes before, "open" until it ends, then "ended". */
export function sessionState(s: LiveSession, now = Date.now()): 'upcoming' | 'open' | 'ended' {
  const start = new Date(s.startsAt).getTime();
  if (now < start - OPENS_BEFORE_MS) return 'upcoming';
  if (now <= start + s.durationMin * 60_000) return 'open';
  return 'ended';
}

/** A calendar file so students can add the session to their phone's calendar. Free, no sign-in. */
function icsHref(s: LiveSession): string {
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const start = new Date(s.startsAt); const end = new Date(start.getTime() + s.durationMin * 60_000);
  const esc = (t: string) => t.replace(/[\\,;]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//The Endowed Academy//Live//EN', 'BEGIN:VEVENT', `UID:${s.id}@endowed.academy`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(start)}`, `DTEND:${f(end)}`,
    `SUMMARY:${esc(s.title)}`, `DESCRIPTION:${esc(`${s.description ? `${s.description}\n\n` : ''}Join: ${s.joinUrl}`)}`, `URL:${s.joinUrl}`, 'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:Live class starts soon', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(body)}`;
}

function useNow(ms = 30_000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

function JoinButton({ s, now }: { s: LiveSession; now: number }) {
  const st = sessionState(s, now);
  if (st === 'open') return <a href={s.joinUrl} target="_blank" rel="noopener noreferrer" className="btn press bg-copper text-obsidian hover:bg-copper/90"><Video className="h-4 w-4" /> Join now</a>;
  if (st === 'ended') return s.recordingUrl ? <a href={s.recordingUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline"><Film className="h-4 w-4" /> Watch the recording</a> : <span className="text-sm text-stone">Recording coming soon</span>;
  return <span className="inline-flex items-center gap-1.5 text-sm text-stone"><Clock className="h-4 w-4" /> Join opens 15 minutes before</span>;
}

/** The next live session, for the student home page. Renders nothing when none is coming up. */
export function NextLiveCard() {
  const list = useAcademy(() => learn.sessions().catch(() => []));
  const now = useNow();
  const next = (list.data ?? []).find((s) => sessionState(s, now) !== 'ended');
  if (!next) return null;
  const st = sessionState(next, now);
  return (
    <Card className={`flex flex-wrap items-center gap-4 p-5 ${st === 'open' ? 'border-copper bg-copper/10' : ''}`} data-tour="next-live" data-testid="next-live">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-obsidian text-copper"><Video className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1 basis-[14rem]">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{st === 'open' ? 'Live now' : 'Next live class'}</p>
        <p className="font-medium">{next.title}</p>
        <p className="text-sm text-stone">{formatWhen(next.startsAt)} · {relative(next.startsAt)}</p>
      </div>
      <JoinButton s={next} now={now} />
    </Card>
  );
}

export function LivePage() {
  const list = useAcademy(() => learn.sessions());
  const now = useNow();
  return (
    <>
      <PageTitle eyebrow="Live classes" title="Join Esther live" intro="Live classes happen on Google Meet or Zoom. The Join button opens 15 minutes before each one starts, and recordings appear here afterwards." />
      <Async state={list} empty={(l) => (l.length ? null : <Empty icon={Video} title="No live classes scheduled yet" body="You’ll get a notification when Esther schedules one." />)}>
        {(items) => {
          const upcoming = items.filter((s) => sessionState(s, now) !== 'ended');
          const past = items.filter((s) => sessionState(s, now) === 'ended').reverse();
          return (
            <div className="space-y-8">
              {upcoming.length > 0 && (
                <section aria-labelledby="live-up"><SectionHeading id="live-up">Coming up</SectionHeading>
                  <ul className="space-y-3">{upcoming.map((s) => (
                    <Card as="li" key={s.id} className="flex flex-wrap items-center gap-4 p-5">
                      <div className="min-w-0 flex-1 basis-[16rem]">
                        <p className="flex flex-wrap items-center gap-2 font-medium">{s.title}{sessionState(s, now) === 'open' && <Pill tone="gold">Live now</Pill>}</p>
                        <p className="text-sm text-stone">{formatWhen(s.startsAt)} · {s.durationMin} min · {relative(s.startsAt)}</p>
                        {s.description && <p className="mt-1 text-sm">{s.description}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <a href={icsHref(s)} download={`${s.title.replace(/[^\w]+/g, '-').toLowerCase()}.ics`} className="btn btn-ghost btn-sm"><CalendarPlus className="h-4 w-4" /> Add to calendar</a>
                        <JoinButton s={s} now={now} />
                      </div>
                    </Card>
                  ))}</ul>
                </section>
              )}
              {past.length > 0 && (
                <section aria-labelledby="live-past"><SectionHeading id="live-past">Past classes</SectionHeading>
                  <ul className="space-y-3">{past.map((s) => (
                    <Card as="li" key={s.id} className="flex flex-wrap items-center gap-4 p-5">
                      <div className="min-w-0 flex-1 basis-[16rem]"><p className="font-medium">{s.title}</p><p className="text-sm text-stone">{formatWhen(s.startsAt)}</p></div>
                      <JoinButton s={s} now={now} />
                    </Card>
                  ))}</ul>
                </section>
              )}
            </div>
          );
        }}
      </Async>
    </>
  );
}

