import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, Award, MessagesSquare, PlayCircle, Headphones, CalendarDays, Users, ChevronDown, ShieldCheck, Mail, MessageCircle, Search } from 'lucide-react';
import { catalog, media } from '@/features/academy/api';
import { useAcademy, Async, Pill, Empty, Field } from '@/features/academy/ui';
import { formatDay, money } from '@/features/academy/rules';
import type { Cohort, TutorCard } from '@/features/academy/types';
import { useHead } from '@/features/seo/useHead';
import { FeaturedStories } from './PublicStories';
import type { CohortOffer } from '@/features/academy/api';

function Section({ children, className = '', tone = 'light', id, label }: { children: ReactNode; className?: string; tone?: 'light' | 'dark' | 'paper'; id?: string; label?: string }) {
  const bg = tone === 'dark' ? 'on-dark bg-obsidian text-ivory' : tone === 'paper' ? 'bg-paper' : 'bg-ivory';
  return <section id={id} aria-label={label} className={`${bg} ${className}`}><div className="container-site py-16 md:py-24">{children}</div></section>;
}

function Eyebrow({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return <p className={`mb-3 text-xs font-semibold uppercase tracking-[0.18em] ${dark ? 'text-copper' : 'text-accent'}`}>{children}</p>;
}

/** An original illustration: pages fanning open with a gold thread, drawn in SVG. */
function HeroArt() {
  return (
    <svg viewBox="0 0 420 380" className="h-auto w-full max-w-[26rem]" aria-hidden>
      <defs>
        <linearGradient id="pg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#FFFFFF" stopOpacity=".16" /><stop offset="1" stopColor="#FFFFFF" stopOpacity=".03" /></linearGradient>
        <linearGradient id="gold" x1="0" x2="1"><stop offset="0" stopColor="#D4AF37" /><stop offset="1" stopColor="#F1DC9A" /></linearGradient>
        <radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#6A3D9A" stopOpacity=".55" /><stop offset="1" stopColor="#6A3D9A" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx="210" cy="190" r="185" fill="url(#glow)" />
      <g className="hero-orbit" style={{ transformOrigin: '210px 190px' }}>
        <circle cx="210" cy="190" r="150" fill="none" stroke="#D4AF37" strokeOpacity=".25" strokeDasharray="2 10" />
        <circle cx="360" cy="190" r="5" fill="#D4AF37" />
      </g>
      {[-24, -12, 0, 12, 24].map((a, i) => (
        <g key={a} transform={`rotate(${a} 210 300)`} style={{ animation: `ea-fade-up 600ms ${120 + i * 70}ms cubic-bezier(.2,.7,.2,1) both` }}>
          <rect x="150" y="80" width="120" height="220" rx="10" fill="url(#pg)" stroke="#FFFFFF" strokeOpacity=".18" />
          {i === 2 && (
            <g>
              <rect x="166" y="106" width="60" height="6" rx="3" fill="url(#gold)" />
              {[124, 138, 152, 166, 180].map((y, k) => <rect key={y} x="166" y={y} width={k % 2 ? 74 : 88} height="4" rx="2" fill="#FFFFFF" fillOpacity=".35" />)}
              <path d="M166 230c20-26 44 22 66-6s30 10 22 30" fill="none" stroke="url(#gold)" strokeWidth="3" strokeLinecap="round" className="hero-thread" />
            </g>
          )}
        </g>
      ))}
      <g style={{ animation: 'ea-pop 600ms 700ms cubic-bezier(.2,.7,.2,1) both' }}>
        <circle cx="300" cy="96" r="24" fill="#24133A" stroke="url(#gold)" strokeWidth="2" />
        <path d="M290 96l7 7 14-15" fill="none" stroke="#D4AF37" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function CohortCard({ offer, dark = false }: { offer: CohortOffer; dark?: boolean }) {
  const c = offer.cohort;
  return (
    <div className={`rounded-lg p-6 ${dark ? 'bg-white/[0.06] ring-1 ring-white/10' : 'border border-line bg-paper shadow-lift'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={`font-serif text-xl ${dark ? 'text-ivory' : 'text-ink'}`}>{c.name}</p>
        {offer.full ? <Pill tone="danger">Full</Pill> : offer.seatsLeft <= 10 ? <Pill tone="gold">{offer.seatsLeft} places left</Pill> : <Pill tone={dark ? 'gold' : 'accent'}>Enrolling now</Pill>}
      </div>
      <dl className={`mt-4 grid grid-cols-2 gap-4 text-sm ${dark ? 'text-mist' : 'text-stone'}`}>
        <div><dt>Starts</dt><dd className={`mt-0.5 font-medium ${dark ? 'text-ivory' : 'text-ink'}`}>{formatDay(c.startDate)}</dd></div>
        <div><dt>Ends</dt><dd className={`mt-0.5 font-medium ${dark ? 'text-ivory' : 'text-ink'}`}>{formatDay(c.endDate)}</dd></div>
        <div><dt>Fee</dt><dd className={`mt-0.5 font-serif text-2xl ${dark ? 'text-copper' : 'text-accent-strong'}`}>{money(c.priceNGN, 'NGN')}</dd>{c.priceUSD != null && <dd className="text-xs">or {money(c.priceUSD, 'USD')}</dd>}</div>
        <div><dt>Format</dt><dd className={`mt-0.5 font-medium ${dark ? 'text-ivory' : 'text-ink'}`}>12 weeks, online</dd></div>
      </dl>
      <Link to={`/enrol/${c.id}`} aria-disabled={offer.full} className={`btn press mt-6 w-full ${offer.full ? 'pointer-events-none opacity-50 ' : ''}${dark ? 'bg-copper text-obsidian hover:bg-[#e2c35a]' : 'btn-primary'}`}>
        {offer.full ? 'Cohort full' : 'Join this cohort'} <ArrowRight className="h-4 w-4" />
      </Link>
      <p className={`mt-2 text-center text-xs ${dark ? 'text-mist' : 'text-stone'}`}>Pay once for the whole cohort. Access lasts until the cohort ends.</p>
    </div>
  );
}

function Portrait({ tutor, className = '' }: { tutor: TutorCard; className?: string }) {
  const img = useAcademy(() => (tutor.photoMediaId ? media.url(tutor.photoMediaId) : Promise.resolve(null)), [tutor.photoMediaId]);
  const initials = tutor.name.split(' ').slice(0, 2).map((w) => w[0]).join('');
  return img.data ? (
    <img src={img.data} alt={tutor.name} className={`aspect-square w-full rounded-lg object-cover ${className}`} />
  ) : (
    <div className={`grid aspect-square w-full place-items-center rounded-lg bg-gradient-to-br from-obsidian to-accent ${className}`} aria-label={`${tutor.name} (photo coming soon)`} role="img">
      <span className="font-serif text-5xl text-copper">{initials}</span>
    </div>
  );
}

// ---------------------------------------------------------------- Home
export function AcademyHome() {
  useHead({ title: 'The Endowed Academy', description: 'A three-month digital media programme: social media management, writing, personal branding and personal growth.' });
  const data = useAcademy(async () => ({ site: await catalog.site(), programme: await catalog.programme(), offers: await catalog.openCohorts() }));
  return (
    <Async state={data} rows={6}>
      {({ site, programme, offers }) => (
        <>
          <section className="on-dark relative overflow-hidden bg-obsidian text-ivory">
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_30rem_at_85%_10%,rgb(106_61_154/0.45),transparent),radial-gradient(40rem_20rem_at_0%_100%,rgb(212_175_55/0.12),transparent)]" />
            <div className="container-site relative grid grid-cols-1 items-center gap-10 py-16 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] md:py-24">
              <div className="motion-stagger">
                <Eyebrow dark>{site.heroEyebrow}</Eyebrow>
                <h1 className="font-serif text-[2.6rem] font-medium leading-[1.04] tracking-tight text-balance md:text-6xl">{site.heroTitle}</h1>
                <p className="mt-5 max-w-xl text-lg leading-relaxed text-mist">{site.heroText}</p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Link to={offers[0] ? `/enrol/${offers[0].cohort.id}` : '/courses'} className="btn press h-12 bg-copper px-6 text-base text-obsidian hover:bg-[#e2c35a]">Join the next cohort <ArrowRight className="h-4 w-4" /></Link>
                  <Link to="/courses" className="btn press h-12 border border-white/20 px-6 text-base text-ivory hover:bg-white/5">Explore the programme</Link>
                </div>
                {offers[0] && <p className="mt-5 text-sm text-mist">Next cohort starts <span className="font-medium text-ivory">{formatDay(offers[0].cohort.startDate)}</span> · {money(offers[0].cohort.priceNGN, 'NGN')} for the full programme</p>}
              </div>
              <div className="flex justify-center md:justify-end"><HeroArt /></div>
            </div>
          </section>

          <Section tone="paper" label="Our promise">
            <div className="mx-auto max-w-3xl text-center">
              <Eyebrow>Why the Endowed Academy</Eyebrow>
              <p className="font-serif text-2xl leading-snug text-ink text-balance md:text-[2.1rem]">{site.promise}</p>
            </div>
            <ul className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
              {site.pillars.map((p, i) => (
                <li key={p.title} className="lift rounded-lg border border-line bg-ivory p-6">
                  <span className="font-serif text-3xl text-[#8A6A12]">0{i + 1}</span>
                  <h3 className="mt-2 font-serif text-xl font-medium">{p.title}</h3>
                  <p className="mt-2 text-stone">{p.text}</p>
                </li>
              ))}
            </ul>
          </Section>

          <Section label="The four courses">
            <div className="grid grid-cols-1 gap-10 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
              <div>
                <Eyebrow>{programme.title}</Eyebrow>
                <h2 className="font-serif text-4xl font-medium leading-tight">Four courses, one learning journey.</h2>
                <p className="mt-4 text-stone">{programme.description}</p>
                <Link to="/courses" className="btn btn-outline press mt-6">See the full curriculum <ArrowRight className="h-4 w-4" /></Link>
              </div>
              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {programme.courses.map((c) => (
                  <li key={c.code} className="lift rounded-lg border border-line bg-paper p-5">
                    <Pill tone="accent">{c.code}</Pill>
                    <h3 className="mt-3 font-serif text-xl font-medium">{c.title}</h3>
                    <p className="mt-1.5 text-sm text-stone">{c.summary}</p>
                    <p className="mt-3 text-xs font-medium text-ink">With {c.tutor}</p>
                  </li>
                ))}
              </ul>
            </div>
          </Section>

          <Section tone="dark" label="How it works">
            <Eyebrow dark>How it works</Eyebrow>
            <h2 className="max-w-2xl font-serif text-4xl font-medium leading-tight text-balance">Learn at your pace, one week at a time.</h2>
            <ol className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { icon: PlayCircle, t: 'A new week every week', d: 'Recorded lessons open each week. Watch them whenever suits you, or switch to audio to save data.' },
                { icon: BookOpen, t: 'Practise with real work', d: 'Assignments and a workbook turn each lesson into something for your portfolio.' },
                { icon: MessagesSquare, t: 'Learn together', d: 'Ask questions on the class board, chat with classmates, and message Esther for mentoring.' },
                { icon: Award, t: 'Graduate with proof', d: 'Finish the programme to receive a certificate you can share and verify.' },
              ].map(({ icon: Icon, t, d }, i) => (
                <li key={t} className="rounded-lg bg-white/[0.05] p-6 ring-1 ring-white/10">
                  <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-copper/15 text-copper"><Icon className="h-5 w-5" aria-hidden /></span><span className="text-xs font-semibold tracking-[0.14em] text-mist">STEP {i + 1}</span></div>
                  <h3 className="mt-4 font-serif text-xl font-medium text-ivory">{t}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-mist">{d}</p>
                </li>
              ))}
            </ol>
          </Section>

          <Section tone="paper" label="About Esther">
            <div className="grid grid-cols-1 items-center gap-10 md:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]">
              <Portrait tutor={site.tutors[0]} className="max-w-xs shadow-cover" />
              <div>
                <Eyebrow>Meet your coach</Eyebrow>
                <blockquote className="font-serif text-2xl leading-snug text-ink md:text-[1.9rem]">“{site.founderStory.split('. ').slice(-2).join('. ')}”</blockquote>
                <p className="mt-4 font-medium">{site.tutors[0].name}</p>
                <p className="text-sm text-stone">{site.tutors[0].role}</p>
                <Link to="/about" className="btn btn-outline press mt-6">Read Esther’s story</Link>
              </div>
            </div>
          </Section>

          <FeaturedStories />

          <Section label="Join">
            <div className="grid grid-cols-1 items-start gap-10 md:grid-cols-2">
              <div>
                <Eyebrow>Next cohort</Eyebrow>
                <h2 className="font-serif text-4xl font-medium leading-tight text-balance">Ready to become endowed with wisdom, skill and impact?</h2>
                <ul className="mt-6 space-y-3 text-stone">
                  {programme.outcomes.slice(0, 4).map((o) => <li key={o} className="flex gap-3"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />{o}</li>)}
                </ul>
              </div>
              <div className="space-y-4">
                {offers.length ? offers.map((o) => <CohortCard key={o.cohort.id} offer={o} />) : <Empty title="Enrolment opens soon" body="The next cohort will be announced here." action={<Link className="btn btn-outline" to="/contact">Contact the academy</Link>} />}
              </div>
            </div>
          </Section>
        </>
      )}
    </Async>
  );
}

// ---------------------------------------------------------------- Programme
export function ProgrammePage() {
  useHead({ title: 'The programme', description: 'Twelve weeks across Social Media Management, Writing, Personal Branding and Growth, Purpose and Success.' });
  const data = useAcademy(async () => ({ programme: await catalog.programme(), weeks: await catalog.curriculum(), offers: await catalog.openCohorts() }));
  const [open, setOpen] = useState<number | null>(1);
  return (
    <Async state={data} rows={6}>
      {({ programme, weeks, offers }) => (
        <>
          <section className="on-dark bg-obsidian text-ivory">
            <div className="container-site py-14 md:py-20 motion-fade-up">
              <Eyebrow dark>The programme</Eyebrow>
              <h1 className="max-w-3xl font-serif text-5xl font-medium leading-[1.05] text-balance">{programme.title}</h1>
              <p className="mt-4 max-w-2xl text-lg text-mist">{programme.tagline} {programme.description}</p>
              <div className="mt-7 flex flex-wrap gap-6 text-sm text-mist">
                <span className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-copper" /> 12 weeks</span>
                <span className="flex items-center gap-2"><PlayCircle className="h-4 w-4 text-copper" /> Recorded lessons, weekly</span>
                <span className="flex items-center gap-2"><Headphones className="h-4 w-4 text-copper" /> Audio versions to save data</span>
                <span className="flex items-center gap-2"><Users className="h-4 w-4 text-copper" /> Class community</span>
              </div>
              {offers.find((o) => !o.full) && <Link to={`/enrol/${offers.find((o) => !o.full)!.cohort.id}`} className="btn press mt-8 h-12 bg-copper px-6 text-obsidian hover:bg-copper/90">Join the next cohort <ArrowRight className="h-4 w-4" /></Link>}
            </div>
          </section>
          <div className="container-site grid grid-cols-1 gap-12 py-14 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="min-w-0">
              <h2 className="font-serif text-3xl font-medium">What you’ll be able to do</h2>
              <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {programme.outcomes.map((o) => <li key={o} className="flex gap-3 rounded-lg border border-line bg-paper p-4"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden /><span>{o}</span></li>)}
              </ul>
              <h2 className="mt-14 font-serif text-3xl font-medium">The courses</h2>
              <ul className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {programme.courses.map((c) => (
                  <li key={c.code} className="rounded-lg border border-line bg-paper p-5"><Pill tone="accent">{c.code}</Pill><h3 className="mt-2 font-serif text-xl">{c.title}</h3><p className="mt-1 text-sm text-stone">{c.summary}</p><p className="mt-2 text-xs font-medium">With {c.tutor}</p></li>
                ))}
              </ul>
              <h2 className="mt-14 font-serif text-3xl font-medium">Week by week</h2>
              <p className="mt-1 text-stone">A new week opens every week. Lesson titles may change slightly as the cohort is finalised.</p>
              <ol className="mt-5 divide-y divide-line rounded-lg border border-line bg-paper">
                {weeks.map((w) => (
                  <li key={w.index}>
                    <h3>
                      <button className="flex w-full items-center gap-4 px-5 py-4 text-left hover:bg-ink/[0.02]" aria-expanded={open === w.index} aria-controls={`wk-${w.index}`} onClick={() => setOpen(open === w.index ? null : w.index)}>
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent/10 font-serif text-accent-strong tabular-nums">{w.index}</span>
                        <span className="min-w-0 flex-1"><span className="block font-medium">{w.title}</span><span className="text-xs text-stone">{w.courseCode} · {w.lessons.length} lesson{w.lessons.length === 1 ? '' : 's'}</span></span>
                        <ChevronDown className={`h-5 w-5 text-stone transition-transform duration-200 ${open === w.index ? 'rotate-180' : ''}`} aria-hidden />
                      </button>
                    </h3>
                    {open === w.index && (
                      <ul id={`wk-${w.index}`} className="motion-fade space-y-2 px-5 pb-5 pl-[4.5rem] text-sm text-stone">
                        {w.lessons.map((l) => <li key={l} className="flex gap-2"><PlayCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />{l}</li>)}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            </div>
            <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start" aria-label="Enrol">
              {offers.map((o) => <CohortCard key={o.cohort.id} offer={o} />)}
              {!offers.length && <Empty title="Enrolment opens soon" body="Check back for the next cohort." />}
            </aside>
          </div>
        </>
      )}
    </Async>
  );
}

// ---------------------------------------------------------------- About
export function AboutPage() {
  useHead({ title: 'About the academy' });
  const data = useAcademy(() => catalog.site());
  return (
    <Async state={data}>
      {(site) => (
        <div className="container-site py-14 md:py-20">
          <div className="grid grid-cols-1 gap-12 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
            <Portrait tutor={site.tutors[0]} className="max-w-sm shadow-cover" />
            <div className="motion-fade-up">
              <Eyebrow>Our story</Eyebrow>
              <h1 className="font-serif text-5xl font-medium leading-tight text-balance">The guide I once needed.</h1>
              <p className="mt-6 font-serif text-xl leading-relaxed text-ink">{site.founderStory}</p>
              <p className="mt-6 text-stone">{site.promise}</p>
              <p className="mt-6 font-medium">{site.tutors[0].name}</p>
              <p className="text-sm text-stone">{site.tutors[0].role}</p>
            </div>
          </div>
          <h2 className="mt-20 font-serif text-3xl font-medium">Your tutors</h2>
          <ul className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {site.tutors.map((t) => (
              <li key={t.name} className="rounded-lg border border-line bg-paper p-5">
                <Portrait tutor={t} className="max-w-[9rem]" />
                <h3 className="mt-4 font-serif text-xl font-medium">{t.name}</h3>
                <p className="text-sm font-medium text-accent-strong">{t.role}</p>
                <p className="mt-2 text-sm text-stone">{t.bio}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Async>
  );
}

// ---------------------------------------------------------------- FAQ
export function FaqPage() {
  useHead({ title: 'Questions' });
  const data = useAcademy(() => catalog.site());
  return (
    <Async state={data}>
      {(site) => (
        <div className="container-site max-w-3xl py-14 md:py-20">
          <Eyebrow>Questions</Eyebrow>
          <h1 className="font-serif text-5xl font-medium">Before you join</h1>
          <div className="mt-8 divide-y divide-line rounded-lg border border-line bg-paper">
            {site.faqs.map((f) => (
              <details key={f.q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">{f.q}<ChevronDown className="h-5 w-5 shrink-0 text-stone transition-transform group-open:rotate-180" aria-hidden /></summary>
                <p className="mt-3 text-stone">{f.a}</p>
              </details>
            ))}
          </div>
          <p className="mt-8 text-stone">Still wondering about something? <Link to="/contact" className="font-medium text-accent-strong underline underline-offset-2">Contact the academy</Link>.</p>
        </div>
      )}
    </Async>
  );
}

// ---------------------------------------------------------------- Contact
export function ContactPage() {
  useHead({ title: 'Contact' });
  const data = useAcademy(() => catalog.site());
  return (
    <Async state={data}>
      {(site) => (
        <div className="container-site max-w-3xl py-14 md:py-20">
          <Eyebrow>Contact</Eyebrow>
          <h1 className="font-serif text-5xl font-medium">Talk to the academy</h1>
          <p className="mt-3 text-stone">{site.contactNote}</p>
          {site.contactEmail || site.contactWhatsApp ? (
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {site.contactEmail && (
                <div className="rounded-lg border border-line bg-paper p-5">
                  <Mail className="h-5 w-5 text-accent" aria-hidden />
                  <p className="mt-3 text-sm text-stone">Email</p>
                  <p className="font-medium break-all"><a className="underline underline-offset-2" href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a></p>
                </div>
              )}
              {site.contactWhatsApp && (
                <div className="rounded-lg border border-line bg-paper p-5">
                  <MessageCircle className="h-5 w-5 text-accent" aria-hidden />
                  <p className="mt-3 text-sm text-stone">WhatsApp</p>
                  <p className="font-medium"><a className="underline underline-offset-2" href={`https://wa.me/${site.contactWhatsApp.replace(/\D/g, '')}`} rel="noopener noreferrer">{site.contactWhatsApp}</a></p>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-8 rounded-lg border border-line bg-paper p-6">
              <p className="font-medium">Contact details are on their way.</p>
              <p className="mt-1 text-sm text-stone">Most questions about dates, fees and how the classes work are answered on the FAQ page.</p>
              <Link to="/faq" className="btn btn-outline mt-4">Read the FAQ</Link>
            </div>
          )}
          <p className="mt-6 text-sm text-stone">Already a student? Use the class chat or message Esther from your dashboard.</p>
        </div>
      )}
    </Async>
  );
}

// ---------------------------------------------------------------- Certificate check
export function VerifyCertificate() {
  useHead({ title: 'Check a certificate' });
  const { code: initial = '' } = useParams();
  const navigate = useNavigate();
  const [code, setCode] = useState(initial);
  const result = useAcademy(() => (initial ? catalog.verifyCertificate(initial) : Promise.resolve(undefined)), [initial]);
  const submit = (e: FormEvent) => { e.preventDefault(); if (code.trim()) navigate(`/verify/${encodeURIComponent(code.trim())}`); };
  return (
    <div className="container-site max-w-xl py-14 md:py-20">
      <Eyebrow>Certificates</Eyebrow>
      <h1 className="font-serif text-4xl font-medium">Check a certificate</h1>
      <p className="mt-2 text-stone">Enter the code printed on an Endowed Academy certificate.</p>
      <form onSubmit={submit} className="mt-6 flex gap-2" role="search">
        <div className="flex-1"><Field label="Certificate code" id="cert-code"><input id="cert-code" className="input uppercase" value={code} onChange={(e) => setCode(e.target.value)} placeholder="EA-XXXX-XXXX" autoComplete="off" /></Field></div>
        <button className="btn btn-primary press mt-[1.65rem] self-start"><Search className="h-4 w-4" /> Check</button>
      </form>
      {initial && !result.loading && (
        result.data ? (
          <div className="mt-8 rounded-lg border border-success/30 bg-success/5 p-6 motion-scale-in" role="status">
            <p className="flex items-center gap-2 font-semibold text-success"><ShieldCheck className="h-5 w-5" /> Valid certificate</p>
            <p className="mt-3 font-serif text-2xl">{result.data.name}</p>
            <p className="text-stone">{result.data.programme} · issued {new Date(result.data.issuedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          </div>
        ) : (
          <div className="mt-8 rounded-lg border border-danger/20 bg-danger/5 p-6" role="status"><p className="font-semibold text-danger">No certificate matches that code.</p><p className="mt-1 text-sm text-stone">Check the code for typos, or contact the academy.</p></div>
        )
      )}
    </div>
  );
}

export type { Cohort };
