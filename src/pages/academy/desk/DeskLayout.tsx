import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, CalendarRange, BookOpenText, Users, ClipboardCheck, Megaphone, MessagesSquare, MessageCircle, BookMarked, Award, CreditCard,
  UserCog, Globe, History, BookOpenCheck, Video, BarChart3, Feather, Menu as MenuIcon, X, LogOut, ExternalLink, PenLine, Sparkles,
} from 'lucide-react';
import { desk, type Permission } from '@/features/academy/api';
import { useAcademy, useAcademySession, Loading, PracticeBanner, Avatar } from '@/features/academy/ui';
import { LogoMark } from '@/components/ui/Logo';
import { TooltipLayer } from '@/features/onboarding/TooltipLayer';

type CohortCtx = { cohortId: string | null; setCohortId: (id: string) => void; cohorts: Awaited<ReturnType<typeof desk.cohorts>> };
const DeskCohort = createContext<CohortCtx>({ cohortId: null, setCohortId: () => {}, cohorts: [] });
export const useDeskCohort = () => useContext(DeskCohort);

const KEY = 'endowed.desk.cohort';

type Item = { to: string; label: string; icon: typeof Users; perm: Permission; end?: boolean; tour?: string };
const GROUPS: { title: string; items: Item[] }[] = [
  { title: 'Teach', items: [
    { to: '/desk', label: 'Overview', icon: LayoutDashboard, perm: 'desk', end: true },
    { to: '/desk/curriculum', label: 'Curriculum', icon: BookOpenText, perm: 'desk', tour: 'nav-curriculum' },
    { to: '/desk/review', label: 'Assignments', icon: ClipboardCheck, perm: 'desk', tour: 'nav-review' },
    { to: '/desk/messages', label: 'Messages', icon: MessageCircle, perm: 'message' },
    { to: '/desk/answers', label: 'Answer library', icon: BookOpenCheck, perm: 'message', tour: 'nav-answers' },
    { to: '/desk/live', label: 'Live sessions', icon: Video, perm: 'desk' },
    { to: '/desk/community', label: 'Community', icon: MessagesSquare, perm: 'moderate' },
    { to: '/desk/stories', label: 'Student stories', icon: Feather, perm: 'moderate', tour: 'nav-stories' },
    { to: '/desk/announcements', label: 'Announcements', icon: Megaphone, perm: 'announce' },
    { to: '/desk/prompts', label: 'Writing prompts', icon: PenLine, perm: 'announce' },
  ] },
  { title: 'People', items: [
    { to: '/desk/students', label: 'Students', icon: Users, perm: 'desk', tour: 'nav-students' },
    { to: '/desk/certificates', label: 'Certificates', icon: Award, perm: 'desk' },
    { to: '/desk/payments', label: 'Payments', icon: CreditCard, perm: 'payments' },
    { to: '/desk/team', label: 'Team', icon: UserCog, perm: 'desk' },
  ] },
  { title: 'Academy', items: [
    { to: '/desk/cohorts', label: 'Cohorts', icon: CalendarRange, perm: 'desk' },
    { to: '/desk/workbook', label: 'Workbook', icon: BookMarked, perm: 'desk' },
    { to: '/desk/site', label: 'Public pages', icon: Globe, perm: 'site', tour: 'nav-site' },
    { to: '/desk/report', label: 'Cohort report', icon: BarChart3, perm: 'desk', tour: 'nav-report' },
    { to: '/desk/activity', label: 'Activity', icon: History, perm: 'desk' },
  ] },
];

export function RequireStaff({ children }: { children: ReactNode }) {
  const { me, loading } = useAcademySession();
  const loc = useLocation();
  if (loading) return <div className="p-10"><Loading /></div>;
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (me.role === 'student') return <Navigate to="/learn" replace />;
  return <>{children}</>;
}

export function DeskLayout() {
  const { me, perms, signOut } = useAcademySession();
  const cohorts = useAcademy(() => desk.cohorts(), []);
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const [cohortId, setCohortIdState] = useState<string | null>(() => { try { return localStorage.getItem(KEY); } catch { return null; } });
  useEffect(() => setOpen(false), [loc.pathname]);
  const list = cohorts.data ?? [];
  const effective = list.find((c) => c.cohort.id === cohortId)?.cohort.id ?? list.find((c) => c.phase === 'running')?.cohort.id ?? list[0]?.cohort.id ?? null;
  const ctx = useMemo<CohortCtx>(() => ({
    cohortId: effective, cohorts: list,
    setCohortId: (id) => { setCohortIdState(id); try { localStorage.setItem(KEY, id); } catch { /* ignore */ } },
  }), [effective, list]);

  const nav = (
    <nav aria-label="Desk" className="space-y-6">
      {GROUPS.map((g) => {
        const items = g.items.filter((i) => perms?.[i.perm]);
        if (!items.length) return null;
        return (
          <div key={g.title}>
            <p className="px-3 pb-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-mist/70">{g.title}</p>
            <ul className="space-y-0.5">
              {items.map(({ to, label, icon: Icon, end, tour }) => (
                <li key={to}>
                  <NavLink to={to} end={end} data-tour={tour} className={({ isActive }) => `flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${isActive ? 'bg-white/10 font-medium text-ivory shadow-[inset_3px_0_0_rgb(var(--copper))]' : 'text-mist hover:bg-white/5 hover:text-ivory'}`}>
                    <Icon className="h-[1.1rem] w-[1.1rem] shrink-0" aria-hidden />{label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );

  const sidebar = (
    <div className="on-dark flex h-full flex-col bg-obsidian text-ivory">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <LogoMark className="h-8 w-8" />
        <div className="leading-tight"><p className="font-serif text-[1.05rem]">The Endowed Academy</p><p className="text-[0.7rem] uppercase tracking-[0.16em] text-copper">Teaching desk</p></div>
      </div>
      <div className="scrollbar-dark flex-1 overflow-y-auto px-3 pb-6">{nav}</div>
      <div className="border-t border-white/10 p-3">
        <Link to="/admin" className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-mist hover:bg-white/5 hover:text-ivory"><Sparkles className="h-4 w-4" /> Blog dashboard</Link>
        <Link to="/" className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-mist hover:bg-white/5 hover:text-ivory"><ExternalLink className="h-4 w-4" /> View the website</Link>
        <div className="mt-2 flex items-center gap-3 rounded-md bg-white/5 px-3 py-2.5">
          <Avatar name={me?.name ?? ''} size="h-8 w-8" onDark />
          <div className="min-w-0 flex-1"><p className="truncate text-sm">{me?.name}</p><p className="text-xs capitalize text-mist">{me?.role}</p></div>
          <button onClick={signOut} className="rounded p-1.5 text-mist hover:bg-white/10 hover:text-ivory" aria-label="Sign out" data-tip="Sign out"><LogOut className="h-4 w-4" /></button>
        </div>
      </div>
    </div>
  );

  return (
    <DeskCohort.Provider value={ctx}>
      <div className="min-h-screen bg-ivory lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
        <a href="#desk-main" className="sr-only-focusable absolute left-4 top-3 z-[60] rounded bg-copper px-3 py-2 text-sm font-semibold text-obsidian">Skip to content</a>
        <aside className="sticky top-0 hidden h-screen lg:block print:hidden">{sidebar}</aside>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Desk menu">
            <div className="absolute inset-0 bg-obsidian/60 motion-fade" onClick={() => setOpen(false)} />
            <div className="motion-drawer absolute inset-y-0 left-0 w-[85vw] max-w-xs">{sidebar}<button className="absolute right-3 top-4 rounded p-2 text-ivory hover:bg-white/10" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button></div>
          </div>
        )}
        <div className="min-w-0">
          <div className="print:hidden"><PracticeBanner compact /></div>
          <header className="sticky top-0 z-30 flex h-14 print:hidden items-center gap-3 border-b border-line bg-ivory/95 px-4 backdrop-blur md:px-8">
            <button className="rounded p-2 hover:bg-ink/5 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><MenuIcon className="h-5 w-5" /></button>
            <div className="flex min-w-0 flex-1 items-center gap-2" data-tour="cohort-switch">
              <label htmlFor="desk-cohort" className="hidden text-sm text-stone sm:block">Cohort</label>
              <select id="desk-cohort" className="input max-w-[15rem] py-1.5 text-sm" value={effective ?? ''} onChange={(e) => ctx.setCohortId(e.target.value)} disabled={!list.length}>
                {list.map(({ cohort, phase }) => <option key={cohort.id} value={cohort.id}>{cohort.name}{phase === 'running' ? ' · running' : phase === 'upcoming' ? ' · upcoming' : ''}</option>)}
              </select>
            </div>
            <Link to="/" className="btn btn-ghost btn-sm hidden sm:inline-flex"><ExternalLink className="h-4 w-4" /> Website</Link>
          </header>
          <main id="desk-main" className="mx-auto max-w-6xl px-4 py-7 md:px-8">
            {effective || loc.pathname.startsWith('/desk/cohorts') || loc.pathname.startsWith('/desk/site') || loc.pathname.startsWith('/desk/team') ? <Outlet /> : cohorts.loading ? <Loading /> : <Outlet />}
          </main>
        </div>
      </div>
      <TooltipLayer />
    </DeskCohort.Provider>
  );
}
