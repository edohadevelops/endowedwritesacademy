import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, GraduationCap, KeyRound, LayoutDashboard, ShieldCheck, Check, X, CreditCard, Clock3 } from 'lucide-react';
import { session, enrol, catalog, isStaff, isPractice } from '@/features/academy/api';
import { AppError, userMessage } from '@/lib/data/errors';
import { useAcademySession, useAcademy, Field, Spinner, Async, Pill } from '@/features/academy/ui';
import { formatDay, money } from '@/features/academy/rules';
import { LogoMark } from '@/components/ui/Logo';
import { useHead } from '@/features/seo/useHead';
import type { PublicPerson } from '@/features/academy/types';

function landingFor(p: PublicPerson, next: string | null) {
  if (next && next.startsWith('/') && !next.startsWith('//')) return next;
  if (isStaff(p.role)) return '/desk';
  return p.onboardedAt ? '/learn' : '/learn/welcome';
}

function AuthShell({ title, intro, children, aside }: { title: string; intro?: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="min-h-screen bg-ivory lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="on-dark relative hidden overflow-hidden bg-obsidian p-12 text-ivory lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(40rem_25rem_at_100%_0%,rgb(106_61_154/0.5),transparent)]" />
        <Link to="/" className="relative inline-flex items-center gap-3"><LogoMark /><span className="font-serif text-xl">The Endowed Academy</span></Link>
        <div className="relative">
          <p className="font-serif text-4xl leading-tight text-balance">Wisdom. Skill.<br /><span className="text-copper">Confidence.</span> Impact.</p>
          <p className="mt-4 max-w-sm text-mist">Recorded lessons every week, real assignments, and a class that grows with you.</p>
        </div>
        {aside ?? <span />}
      </div>
      <main id="main" className="flex min-h-screen flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-md motion-fade-up">
          <Link to="/" className="mb-8 inline-flex items-center gap-2 lg:hidden"><LogoMark className="h-8 w-8" /><span className="font-serif text-lg">The Endowed Academy</span></Link>
          <h1 className="font-serif text-[2.2rem] font-medium leading-tight">{title}</h1>
          {intro && <div className="mt-2 text-stone">{intro}</div>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}

export function PasswordInput({ id, value, onChange, autoComplete, invalid }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; invalid?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} type={show ? 'text' : 'password'} className="input pr-11" value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} aria-invalid={invalid} required />
      <button type="button" className="absolute inset-y-0 right-0 grid w-11 place-items-center text-stone hover:text-ink" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

function PracticePanel({ onDone }: { onDone: (p: PublicPerson) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const go = async (kind: 'student' | 'owner' | 'assistant') => {
    setBusy(kind);
    try { onDone(await session.practiceAs(kind)); } finally { setBusy(null); }
  };
  if (!isPractice) return null;
  return (
    <div className="mt-8 rounded-lg border border-copper/40 bg-copper/10 p-4" data-testid="practice-panel">
      <p className="text-sm font-semibold text-ink">Practice mode: try the academy as</p>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {([['student', 'A student', GraduationCap], ['owner', 'Esther', LayoutDashboard], ['assistant', 'Assistant', KeyRound]] as const).map(([k, label, Icon]) => (
          <button key={k} type="button" className="btn btn-outline press justify-start bg-paper" onClick={() => go(k)} disabled={!!busy}>
            {busy === k ? <Spinner /> : <Icon className="h-4 w-4 text-accent" />} {label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-stone">Sample accounts with sample content. Nothing here is real or shared.</p>
    </div>
  );
}

export function StudentLogin() {
  useHead({ title: 'Sign in', noindex: true });
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { refresh } = useAcademySession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const next = params.get('next');
  const done = async (p: PublicPerson) => { await refresh(); navigate(landingFor(p, next), { replace: true }); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await done(await session.signIn(email, password)); } catch (err) { setError(userMessage(err)); } finally { setBusy(false); }
  };
  return (
    <AuthShell title="Welcome back" intro={<>New here? <Link to={`/register${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-medium text-accent-strong underline underline-offset-2">Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Email" id="email"><input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></Field>
        <Field label="Password" id="password"><PasswordInput id="password" value={password} onChange={setPassword} autoComplete="current-password" invalid={!!error} /></Field>
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="flex items-center justify-between gap-3 pt-1">
          <Link to="/forgot-password" className="text-sm text-stone underline underline-offset-2 hover:text-ink">Forgot your password?</Link>
          <button className="btn btn-primary press" disabled={busy}>{busy ? <Spinner /> : null} Sign in</button>
        </div>
      </form>
      <PracticePanel onDone={done} />
    </AuthShell>
  );
}

export function StudentRegister() {
  useHead({ title: 'Create your account', noindex: true });
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { refresh } = useAcademySession();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const next = params.get('next');
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(''); setErrors({});
    try {
      const p = await session.register(form);
      await refresh();
      navigate(next && next.startsWith('/') ? next : landingFor(p, null), { replace: true });
    } catch (err) {
      if (err instanceof AppError && err.fields) setErrors(err.fields);
      setError(userMessage(err));
    } finally { setBusy(false); }
  };
  return (
    <AuthShell title="Create your account" intro={<>Already have one? <Link to={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-medium text-accent-strong underline underline-offset-2">Sign in</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Full name" id="name" error={errors.name}><input id="name" className="input" value={form.name} onChange={set('name')} autoComplete="name" aria-invalid={!!errors.name} required /></Field>
        <Field label="Email" id="reg-email" error={errors.email}><input id="reg-email" type="email" className="input" value={form.email} onChange={set('email')} autoComplete="email" aria-invalid={!!errors.email} required /></Field>
        <Field label="WhatsApp number (optional)" id="phone" hint="Only used by the academy to reach you about your classes."><input id="phone" type="tel" className="input" value={form.phone} onChange={set('phone')} autoComplete="tel" /></Field>
        <Field label="Password" id="reg-password" error={errors.password} hint="At least 12 characters, with letters and numbers."><PasswordInput id="reg-password" value={form.password} onChange={(v) => setForm((f) => ({ ...f, password: v }))} autoComplete="new-password" invalid={!!errors.password} /></Field>
        {error && !Object.keys(errors).length && <p className="field-error" role="alert">{error}</p>}
        <button className="btn btn-primary press w-full" disabled={busy}>{busy ? <Spinner /> : null} Create account</button>
        <p className="text-xs text-stone">Creating an account doesn’t charge you. You choose a cohort and pay separately.</p>
      </form>
    </AuthShell>
  );
}

export function ForgotPassword() {
  useHead({ title: 'Reset your password', noindex: true });
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError('');
    try { await session.requestPasswordReset(email); setSent(true); } catch (err) { setError(userMessage(err)); }
  };
  return (
    <AuthShell title="Reset your password" intro="We’ll email you a link to choose a new password.">
      {sent ? (
        <div className="rounded-lg border border-success/30 bg-success/5 p-5 motion-scale-in" role="status">
          <p className="font-medium">Check your email</p>
          <p className="mt-1 text-sm text-stone">If an account uses {email}, a reset link is on its way. {isPractice && <strong>In practice mode no email is sent.</strong>}</p>
          <Link to="/login" className="btn btn-outline mt-4">Back to sign in</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Email" id="fp-email" error={error}><input id="fp-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
          <button className="btn btn-primary press w-full">Send reset link</button>
          <Link to="/login" className="block text-center text-sm text-stone underline underline-offset-2">Back to sign in</Link>
        </form>
      )}
    </AuthShell>
  );
}

// ---------------------------------------------------------------- Enrolment
const STEPS = ['Account', 'Review', 'Payment', 'Done'];
function Steps({ at }: { at: number }) {
  return (
    <ol className="mb-8 flex flex-wrap items-center gap-2 text-xs font-medium" aria-label="Enrolment steps">
      {STEPS.map((s, i) => (
        <li key={s} className="flex items-center gap-2" aria-current={i === at ? 'step' : undefined}>
          <span className={`grid h-6 w-6 place-items-center rounded-full ${i < at ? 'bg-success text-white' : i === at ? 'bg-accent text-white' : 'bg-ink/10 text-stone'}`}>{i < at ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>
          <span className={i === at ? 'text-ink' : 'hidden text-stone sm:inline'}>{s}</span>
          {i < STEPS.length - 1 && <span className="h-px w-5 bg-line" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}

export function EnrolPage() {
  useHead({ title: 'Enrol', noindex: true });
  const { cohortId = '' } = useParams();
  const navigate = useNavigate();
  const { me } = useAcademySession();
  const data = useAcademy(async () => ({ cohort: await catalog.cohort(cohortId), offer: (await catalog.openCohorts()).find((o) => o.cohort.id === cohortId) ?? null, mine: me ? await enrol.mine() : [] }), [cohortId, me?.id]);
  const [currency, setCurrency] = useState<'NGN' | 'USD'>('NGN');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const start = async () => {
    setBusy(true); setError('');
    try { const p = await enrol.start(cohortId, currency); navigate(`/enrol/${cohortId}/pay/${p.id}`); } catch (e) { setError(userMessage(e)); } finally { setBusy(false); }
  };
  return (
    <div className="container-site max-w-4xl py-12 md:py-16">
      <Async state={data}>
        {({ cohort, offer, mine }) => {
          if (!cohort || !offer) return <div className="text-center"><h1 className="font-serif text-3xl">Enrolment isn’t open for this cohort</h1><Link to="/courses" className="btn btn-primary mt-6">See current cohorts</Link></div>;
          const already = mine.find((m) => m.cohort.id === cohortId && m.enrolment.status === 'active');
          return (
            <>
              <Steps at={!me ? 0 : 1} />
              <div className="grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
                <div className="motion-fade-up">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Enrolment</p><h1 className="mt-1 font-serif text-4xl font-medium leading-tight">{cohort.name}</h1>
                  {!me ? (
                    <div className="mt-6 rounded-lg border border-line bg-paper p-6">
                      <p className="font-medium">First, your account</p>
                      <p className="mt-1 text-sm text-stone">You’ll use it to watch lessons, hand in work and talk to your class.</p>
                      <div className="mt-5 flex flex-wrap gap-3">
                        <Link className="btn btn-primary press" to={`/register?next=${encodeURIComponent(`/enrol/${cohortId}`)}`}>Create an account <ArrowRight className="h-4 w-4" /></Link>
                        <Link className="btn btn-outline press" to={`/login?next=${encodeURIComponent(`/enrol/${cohortId}`)}`}>I already have one</Link>
                      </div>
                    </div>
                  ) : already ? (
                    <div className="mt-6 rounded-lg border border-success/30 bg-success/5 p-6"><p className="font-medium">You’re already enrolled in this cohort.</p><Link className="btn btn-primary mt-4" to="/learn">Go to your dashboard</Link></div>
                  ) : (
                    <div className="mt-6 space-y-5 rounded-lg border border-line bg-paper p-6">
                      <p className="text-sm text-stone">Signed in as <strong className="text-ink">{me.email}</strong></p>
                      {cohort.priceUSD != null && (
                        <fieldset>
                          <legend className="field-label">Pay in</legend>
                          <div className="flex gap-2">
                            {(['NGN', 'USD'] as const).map((c) => (
                              <label key={c} className={`press flex flex-1 cursor-pointer items-center gap-2 rounded border px-3 py-2.5 ${currency === c ? 'border-accent bg-accent/5' : 'border-line'}`}>
                                <input type="radio" name="currency" checked={currency === c} onChange={() => setCurrency(c)} /> {c === 'NGN' ? 'Naira' : 'US dollars'}
                              </label>
                            ))}
                          </div>
                        </fieldset>
                      )}
                      <label className="flex items-start gap-3 text-sm">
                        <input type="checkbox" className="mt-1 h-4 w-4 accent-[rgb(var(--accent))]" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                        <span>I understand lessons open weekly, can’t be downloaded, and close when the cohort ends on {formatDay(cohort.endDate)}.</span>
                      </label>
                      {error && <p className="field-error" role="alert">{error}</p>}
                      <button className="btn btn-primary press h-12 w-full text-base" disabled={!agree || busy || offer.full} onClick={start}>
                        {busy ? <Spinner /> : <CreditCard className="h-4 w-4" />} Continue to payment
                      </button>
                    </div>
                  )}
                </div>
                <aside className="h-fit rounded-lg bg-obsidian p-6 text-ivory on-dark" aria-label="Order summary">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-copper">Summary</p>
                  <p className="mt-3 font-serif text-xl">{cohort.name}</p>
                  <p className="text-sm text-mist">{formatDay(cohort.startDate)} to {formatDay(cohort.endDate)}</p>
                  <ul className="mt-5 space-y-2 text-sm text-mist">
                    {['12 weeks of recorded lessons', 'Audio versions to save data', 'Assignments with personal feedback', 'Workbook, class community and mentoring', 'Certificate on completion'].map((x) => <li key={x} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-copper" />{x}</li>)}
                  </ul>
                  <div className="mt-6 flex items-baseline justify-between border-t border-white/10 pt-4"><span className="text-mist">Total</span><span className="font-serif text-3xl text-copper">{money(currency === 'USD' && cohort.priceUSD != null ? cohort.priceUSD : cohort.priceNGN, currency)}</span></div>
                  <p className="mt-1 text-xs text-mist">One payment for the whole cohort.</p>
                </aside>
              </div>
            </>
          );
        }}
      </Async>
    </div>
  );
}

export function PaymentPage() {
  useHead({ title: 'Payment', noindex: true });
  const { cohortId = '', paymentId = '' } = useParams();
  const navigate = useNavigate();
  const { refresh } = useAcademySession();
  const pay = useAcademy(() => enrol.payment(paymentId), [paymentId]);
  const cohort = useAcademy(() => catalog.cohort(cohortId), [cohortId]);
  const [phase, setPhase] = useState<'checkout' | 'verifying' | 'success' | 'failed'>('checkout');
  useEffect(() => {
    if (pay.data?.status === 'success') setPhase('success');
  }, [pay.data?.status]);
  const complete = async (outcome: 'success' | 'failed') => {
    setPhase('verifying');
    // A real provider confirms on the server; the short wait mirrors that check.
    await new Promise((r) => setTimeout(r, 1100));
    const p = await enrol.practiceComplete(paymentId, outcome);
    await refresh();
    setPhase(p.status === 'success' ? 'success' : 'failed');
  };
  const retry = async () => { const p = await enrol.start(cohortId, pay.data?.currency ?? 'NGN'); navigate(`/enrol/${cohortId}/pay/${p.id}`, { replace: true }); setPhase('checkout'); };
  return (
    <div className="container-site max-w-xl py-12 md:py-16">
      <Steps at={phase === 'success' ? 3 : 2} />
      <Async state={pay}>
        {(p) => !p ? <p>Payment not found. <Link to="/courses" className="underline">Start again</Link></p> : (
          <div className="rounded-lg border border-line bg-paper p-6 shadow-lift" aria-live="polite">
            {phase === 'checkout' && (
              <div className="motion-fade-up">
                <div className="flex items-center justify-between"><h1 className="font-serif text-3xl font-medium">Payment</h1><Pill tone="gold">Practice checkout</Pill></div>
                <p className="mt-2 text-stone">{cohort.data?.name}</p>
                <div className="mt-5 flex items-baseline justify-between rounded bg-ivory px-4 py-3"><span className="text-stone">Amount</span><span className="font-serif text-2xl tabular-nums">{money(p.amount, p.currency)}</span></div>
                <p className="mt-2 text-xs text-stone">Reference {p.reference}</p>
                <p className="mt-5 rounded border border-copper/40 bg-copper/10 p-3 text-sm">This is a practice checkout. No money moves. When Paystack is connected, this step opens Paystack’s secure payment page instead.</p>
                <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button className="btn btn-primary press h-12" onClick={() => complete('success')}><ShieldCheck className="h-4 w-4" /> Pay {money(p.amount, p.currency)}</button>
                  <button className="btn btn-outline press h-12" onClick={() => complete('failed')}>Try a failed payment</button>
                </div>
              </div>
            )}
            {phase === 'verifying' && (
              <div className="py-8 text-center motion-fade" role="status">
                <Clock3 className="mx-auto h-10 w-10 animate-pulse text-accent" aria-hidden />
                <h1 className="mt-4 font-serif text-2xl">Confirming your payment…</h1>
                <p className="mt-1 text-sm text-stone">This usually takes a few seconds. Please don’t close this page.</p>
              </div>
            )}
            {phase === 'success' && (
              <div className="relative py-6 text-center">
                <Celebrate />
                <span className="motion-pop mx-auto grid h-16 w-16 place-items-center rounded-full bg-success text-white"><svg viewBox="0 0 24 24" className="motion-check h-8 w-8"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                <h1 className="mt-4 font-serif text-3xl">You’re in!</h1>
                <p className="mt-2 text-stone">Payment confirmed. Welcome to {cohort.data?.name}.</p>
                <p className="mt-1 text-xs text-stone">Receipt reference {p.reference}</p>
                <Link to="/learn/welcome" className="btn btn-primary press mt-6 h-12 px-6">Set up your learning space <ArrowRight className="h-4 w-4" /></Link>
              </div>
            )}
            {phase === 'failed' && (
              <div className="py-6 text-center motion-fade-up" role="alert">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-danger/10 text-danger"><X className="h-7 w-7" /></span>
                <h1 className="mt-4 font-serif text-2xl">The payment didn’t go through</h1>
                <p className="mt-2 text-stone">You haven’t been charged. Check your card or bank details and try again. Your account and choices are saved.</p>
                <div className="mt-6 flex flex-wrap justify-center gap-2"><button className="btn btn-primary press" onClick={retry}>Try again</button><Link to="/contact" className="btn btn-outline">Get help</Link></div>
              </div>
            )}
          </div>
        )}
      </Async>
    </div>
  );
}

/** A short, one-time burst of gold and purple. Skipped entirely with reduced motion. */
export function Celebrate() {
  const pieces = Array.from({ length: 18 }, (_, i) => i);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-24 overflow-hidden motion-reduce:hidden">
      {pieces.map((i) => (
        <span key={i} className="confetti-piece" style={{ left: `${8 + (i * 84) / pieces.length}%`, top: `${(i % 3) * 6}px`, background: i % 3 === 0 ? 'rgb(var(--copper))' : i % 3 === 1 ? 'rgb(var(--accent))' : '#E8D5A8', animationDelay: `${(i % 6) * 40}ms` }} />
      ))}
    </div>
  );
}
