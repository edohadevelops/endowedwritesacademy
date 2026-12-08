// Shared building blocks for the academy pages: one place for cards, states,
// progress and form fields, so every screen behaves the same way.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Inbox, Loader2, Lock, WifiOff } from 'lucide-react';
import { useAsync } from '@/lib/hooks';
import { session, desk, isStaff } from './api';
import { relative } from './rules';
import type { PublicPerson } from './types';
import type { Permission } from './api';

// ------------------------------------------------------------------ data hook
/** useAsync that refreshes whenever any academy data changes. */
export function useAcademy<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  return useAsync(fn, deps, ['academy']);
}

// ------------------------------------------------------------------ session
interface SessionCtx {
  me: PublicPerson | null;
  loading: boolean;
  perms: Record<Permission, boolean> | null;
  refresh: () => Promise<PublicPerson | null>;
  signOut: () => Promise<void>;
}
const Ctx = createContext<SessionCtx | null>(null);

export function AcademySessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<PublicPerson | null>(null);
  const [perms, setPerms] = useState<Record<Permission, boolean> | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    const p = await session.me().catch(() => null);
    setMe(p);
    setPerms(p && isStaff(p.role) ? (await desk.me())?.perms ?? null : null);
    setLoading(false);
    if (p) document.documentElement.toggleAttribute('data-reduce-motion', p.preferences.reducedMotion);
    return p;
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const signOut = useCallback(async () => { await session.signOut(); setMe(null); setPerms(null); }, []);
  return <Ctx.Provider value={{ me, loading, perms, refresh, signOut }}>{children}</Ctx.Provider>;
}
export function useAcademySession(): SessionCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAcademySession must be used inside AcademySessionProvider');
  return c;
}

// ------------------------------------------------------------------ layout pieces
export function PageTitle({ eyebrow, title, intro, actions, tour }: { eyebrow?: string; title: string; intro?: ReactNode; actions?: ReactNode; tour?: string }) {
  return (
    <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between" data-tour={tour}>
      <div className="min-w-0">
        {eyebrow && <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-accent">{eyebrow}</p>}
        <h1 className="font-serif text-[2rem] font-medium leading-tight text-ink md:text-[2.3rem]">{title}</h1>
        {intro && <div className="mt-2 max-w-2xl text-stone">{intro}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Card({ children, className = '', as: As = 'section', ...rest }: { children: ReactNode; className?: string; as?: 'section' | 'div' | 'article' | 'li' } & Record<string, unknown>) {
  // A page may give a card its own background (a dark banner, a tinted note); otherwise it's paper.
  const bg = /(^|\s)(bg-(?!opacity)|from-)/.test(className) ? '' : 'bg-paper';
  const border = /(^|\s)border-(?!line|t\b|b\b|l\b|r\b|\d)/.test(className) ? 'border' : 'border border-line';
  return <As className={`rounded-lg ${border} ${bg} ${className}`} {...rest}>{children}</As>;
}

export function SectionHeading({ children, action, id }: { children: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 id={id} className="font-serif text-xl font-medium">{children}</h2>
      {action}
    </div>
  );
}

export function Empty({ title, body, action, icon: Icon = Inbox }: { title: string; body?: ReactNode; action?: ReactNode; icon?: typeof Inbox }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-line bg-paper/60 px-6 py-10 text-center">
      <Icon className="h-8 w-8 text-accent/60" aria-hidden />
      <p className="mt-3 font-medium text-ink">{title}</p>
      {body && <div className="mt-1 max-w-md text-sm text-stone">{body}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Loading({ label = 'Loading…', rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton h-16 w-full" style={{ opacity: 1 - i * 0.2 }} />)}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  const offline = typeof navigator !== 'undefined' && !navigator.onLine;
  const msg = error instanceof Error ? error.message : 'Something went wrong.';
  return (
    <div role="alert" className="rounded-lg border border-danger/20 bg-danger/5 p-5">
      <div className="flex items-start gap-3">
        {offline ? <WifiOff className="mt-0.5 h-5 w-5 text-danger" /> : <AlertTriangle className="mt-0.5 h-5 w-5 text-danger" />}
        <div>
          <p className="font-medium text-ink">{offline ? 'You’re offline' : 'This didn’t load'}</p>
          <p className="mt-1 text-sm text-stone">{offline ? 'Check your connection. Anything you typed is still here.' : msg}</p>
          {retry && <button className="btn btn-outline btn-sm mt-3" onClick={retry}>Try again</button>}
        </div>
      </div>
    </div>
  );
}

/** Renders loading, error and empty states consistently around async data. */
export function Async<T>({ state, children, empty, rows }: { state: { data: T | undefined; error: unknown; loading: boolean; reload: () => void }; children: (data: T) => ReactNode; empty?: (data: T) => ReactNode | null; rows?: number }) {
  if (state.error) return <ErrorState error={state.error} retry={state.reload} />;
  if (state.data === undefined) return <Loading rows={rows} />;
  const e = empty?.(state.data);
  if (e) return <>{e}</>;
  return <>{children(state.data)}</>;
}

export function Pill({ tone = 'neutral', children, className = '' }: { tone?: 'neutral' | 'accent' | 'gold' | 'success' | 'warn' | 'danger' | 'dark'; children: ReactNode; className?: string }) {
  const tones = {
    neutral: 'bg-ink/[0.06] text-ink',
    accent: 'bg-accent/10 text-accent-strong',
    gold: 'bg-copper/20 text-[#6B5310]',
    success: 'bg-success/10 text-success',
    warn: 'bg-warn/10 text-warn',
    danger: 'bg-danger/10 text-danger',
    dark: 'bg-obsidian text-ivory',
  };
  return <span className={`inline-flex items-center gap-1 max-w-full rounded-full leading-snug px-2.5 py-0.5 text-xs font-semibold ${tones[tone]} ${className}`}>{children}</span>;
}

export function ProgressBar({ value, max, label, className = '' }: { value: number; max: number; label: string; className?: string }) {
  const pct = max ? Math.round((value / max) * 100) : 0;
  return (
    <div className={className}>
      <div className="h-2 overflow-hidden rounded-full bg-accent/10" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-valuetext={`${value} of ${max}`}>
        <div className="h-full rounded-full bg-gradient-to-r from-accent to-copper transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Ring({ value, max, size = 88, label }: { value: number; max: number; size?: number; label: string }) {
  const r = size / 2 - 7; const c = 2 * Math.PI * r; const pct = max ? value / max : 0;
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${value} of ${max}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--accent) / 0.12)" strokeWidth={7} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#ringGrad)" strokeWidth={7} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="transition-[stroke-dashoffset] duration-700 ease-out" />
        <defs><linearGradient id="ringGrad" x1="0" x2="1"><stop offset="0" stopColor="rgb(var(--accent))" /><stop offset="1" stopColor="rgb(var(--copper))" /></linearGradient></defs>
      </svg>
      <span className="absolute text-center font-serif text-xl font-medium leading-none tabular-nums">{Math.round(pct * 100)}<span className="text-xs">%</span></span>
    </div>
  );
}

export function Avatar({ name, size = 'h-9 w-9', role, onDark = false }: { name: string; size?: string; role?: string; onDark?: boolean }) {
  const initials = name.replace(/\(.*?\)/g, '').split(/\s+/).map((w) => w.replace(/[^\p{L}]/gu, '')).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  const staff = role && role !== 'student';
  return <span aria-hidden className={`inline-grid shrink-0 place-items-center rounded-full font-semibold ${size} ${onDark ? 'bg-white/10 text-ivory' : staff ? 'bg-obsidian text-copper' : 'bg-accent/10 text-accent-strong'} text-xs`}>{initials}</span>;
}

export function When({ at }: { at: string }) {
  return <time dateTime={at} title={new Date(at).toLocaleString()}>{relative(at)}</time>;
}

export function Field({ label, hint, error, children, id }: { label: string; hint?: ReactNode; error?: string; children: ReactNode; id: string }) {
  return (
    <div>
      <label htmlFor={id} className="field-label">{label}</label>
      {children}
      {hint && !error && <p className="field-hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="field-error" id={`${id}-error`} role="alert">{error}</p>}
    </div>
  );
}

export function LockedNotice({ title, message, availableAt, action }: { title: string; message: string; availableAt?: string | null; action?: ReactNode }) {
  return (
    <div className="mx-auto max-w-lg rounded-lg border border-line bg-paper p-8 text-center motion-fade-up">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent/10"><Lock className="h-5 w-5 text-accent" aria-hidden /></span>
      <h1 className="mt-4 font-serif text-2xl font-medium">{title}</h1>
      <p className="mt-2 text-stone">{message}</p>
      {availableAt && <p className="mt-2 text-sm font-medium text-ink">Opens {new Date(availableAt).toLocaleString(undefined, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} aria-hidden />;
}

export function PracticeBanner({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-copper/90 px-4 text-center text-obsidian ${compact ? 'py-1 text-xs' : 'py-1.5 text-[0.8rem]'}`} role="note">
      <span><strong>Practice mode.</strong><span className="hidden sm:inline"> Sample content, saved in this browser only. No real payments or emails.</span></span>
      <Link to="/login" className="font-semibold underline underline-offset-2">Switch account</Link>
    </div>
  );
}
