import { useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { Home, BookOpenCheck, ClipboardList, MessagesSquare, PenLine, Map, Bell, Settings, LogOut, MoreHorizontal, X, BookMarked, Mail, Megaphone, NotebookPen, Video, Feather } from 'lucide-react';
import { useAcademySession, useAcademy, PracticeBanner, Avatar } from '@/features/academy/ui';
import { inbox, learn, isStaff, isPractice } from '@/features/academy/api';
import { LogoMark } from '@/components/ui/Logo';
import { TooltipLayer } from '@/features/onboarding/TooltipLayer';
import { useHead } from '@/features/seo/useHead';

const MAIN = [
  { to: '/learn', label: 'Home', icon: Home, end: true, tip: 'What to do next' },
  { to: '/learn/course', label: 'My course', icon: BookOpenCheck, end: false, tip: 'Every week and lesson' },
  { to: '/learn/assignments', label: 'Assignments', icon: ClipboardList, end: false, tip: 'Hand in work and read feedback' },
  { to: '/learn/community', label: 'Community', icon: MessagesSquare, end: false, tip: 'Ask questions and help classmates' },
  { to: '/learn/messages', label: 'Messages', icon: Mail, end: false, tip: 'Class chat and private messages to Esther' },
];
const MORE = [
  { to: '/learn/stories', label: 'Stories', icon: Feather, tip: 'Read and write student stories' },
  { to: '/learn/live', label: 'Live classes', icon: Video, tip: 'Join live classes and watch recordings' },
  { to: '/learn/workbook', label: 'Workbook', icon: BookMarked, tip: 'Read the course workbook' },
  { to: '/learn/writing', label: 'Writing Lab', icon: PenLine, tip: 'Weekly prompts and your private drafts' },
  { to: '/learn/progress', label: 'My progress', icon: Map, tip: 'Your twelve-week roadmap' },
  { to: '/learn/notes', label: 'My notes', icon: NotebookPen, tip: 'Everything you noted in lessons' },
  { to: '/learn/announcements', label: 'Announcements', icon: Megaphone, tip: 'News from Esther' },
  { to: '/learn/settings', label: 'Settings', icon: Settings, tip: 'Profile, Data Saver and notifications' },
];

export function RequireStudent() {
  const { me, loading } = useAcademySession();
  const { pathname, search } = useLocation();
  if (loading) return <div className="grid min-h-screen place-items-center bg-ivory text-stone">Loading…</div>;
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />;
  // Staff use the desk; they can still open lessons to preview them.
  if (isStaff(me.role) && !pathname.startsWith('/learn/lesson/')) return <Navigate to="/desk" replace />;
  if (!me.onboardedAt && pathname !== '/learn/welcome' && !isStaff(me.role)) return <Navigate to="/learn/welcome" replace />;
  return <StudentLayout />;
}

function StudentLayout() {
  useHead({ title: 'My learning', noindex: true });
  const { me, signOut } = useAcademySession();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [more, setMore] = useState(false);
  const unread = useAcademy(() => inbox.unread());
  const channels = useAcademy(() => learn.channels().catch(() => []));
  const msgUnread = (channels.data ?? []).reduce((s, c) => s + c.unread, 0);
  useEffect(() => setMore(false), [pathname]);
  // Deadline reminders: checked when the academy opens, then hourly while it stays open.
  useEffect(() => {
    void learn.checkReminders().catch(() => 0);
    const t = setInterval(() => { void learn.checkReminders().catch(() => 0); }, 60 * 60_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!more) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setMore(false);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [more]);
  const studio = pathname.startsWith('/learn/lesson/');
  const out = async () => { await signOut(); navigate('/login', { replace: true }); };
  if (studio) return (<><Outlet /><TooltipLayer /></>);

  const badge = (to: string) => (to === '/learn/messages' && msgUnread > 0 ? <span className="ml-auto rounded-full bg-copper px-1.5 text-[0.68rem] font-bold text-obsidian" aria-label={`${msgUnread} unread`}>{msgUnread}</span> : null);

  return (
    <div className="min-h-screen bg-ivory">
      <div className="lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
        <aside className="on-dark sticky top-0 hidden h-screen flex-col bg-obsidian text-mist lg:flex" aria-label="Learning menu">
          <Link to="/learn" className="flex h-16 items-center gap-2.5 px-5"><LogoMark className="h-8 w-8" /><span className="leading-tight"><span className="block font-serif text-[1.05rem] text-ivory">The Endowed Academy</span><span className="block text-[0.7rem] uppercase tracking-[0.16em] text-copper">My learning</span></span></Link>
          <nav className="scrollbar-dark flex-1 overflow-y-auto px-3 py-3 [@media(max-height:760px)]:py-1.5" data-tour="learn-nav">
            <ul className="space-y-0.5">
              {[...MAIN, ...MORE].map(({ to, label, icon: Icon, tip, ...r }) => (
                <li key={to}>
                  <NavLink to={to} end={'end' in r ? (r as { end: boolean }).end : false} data-tip={tip} className={({ isActive }) => `press flex min-h-10 items-center gap-3 rounded px-3 text-[0.92rem] [@media(max-height:760px)]:min-h-[2.15rem] ${isActive ? 'bg-accent text-white' : 'hover:bg-white/5 hover:text-ivory'}`}>
                    <Icon className="h-[1.1rem] w-[1.1rem]" aria-hidden /> {label} {badge(to)}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="border-t border-white/5 p-4">
            <div className="flex items-center gap-3">
              <Avatar name={me?.name ?? ''} onDark />
              <div className="min-w-0 flex-1 text-sm"><p className="truncate font-medium text-ivory">{me?.name}</p><p className="truncate text-xs">{me?.email}</p></div>
              <button className="rounded p-2 hover:bg-white/5 hover:text-ivory" onClick={out} aria-label="Sign out" data-tip="Sign out"><LogOut className="h-4 w-4" /></button>
            </div>
          </div>
        </aside>
        <div className="min-w-0 pb-20 lg:pb-0">
          {isPractice && <PracticeBanner compact />}
          <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-ivory/90 px-4 backdrop-blur md:px-8">
            <Link to="/learn" className="flex items-center gap-2 lg:invisible"><LogoMark className="h-7 w-7" /><span className="font-serif text-base">The Endowed Academy</span></Link>
            <div className="flex items-center gap-1">
              <Link to="/learn/notifications" className="relative grid h-10 w-10 place-items-center rounded-full text-ink hover:bg-ink/5" aria-label={`Notifications${unread.data ? `, ${unread.data} unread` : ''}`} data-tip="Notifications" data-tour="learn-bell">
                <Bell className="h-5 w-5" />
                {!!unread.data && <span className="motion-pop absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-copper px-1 text-[0.62rem] font-bold text-obsidian">{unread.data}</span>}
              </Link>
              <Link to="/learn/settings" className="rounded-full p-1 hover:bg-ink/5 lg:hidden" aria-label="Settings"><Avatar name={me?.name ?? ''} size="h-8 w-8" /></Link>
            </div>
          </div>
          <main id="main" className="mx-auto max-w-6xl px-4 py-7 md:px-8 md:py-9 motion-fade">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Phone navigation: the four most used places, then everything else. */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Learning menu">
        <ul className="grid grid-cols-5">
          {MAIN.slice(0, 4).map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink to={to} end={end} className={({ isActive }) => `flex h-16 flex-col items-center justify-center gap-1 text-[0.7rem] font-medium ${isActive ? 'text-accent' : 'text-stone'}`}>
                <Icon className="h-5 w-5" aria-hidden />{label.replace('My course', 'Course')}
              </NavLink>
            </li>
          ))}
          <li>
            <button className={`relative flex h-16 w-full flex-col items-center justify-center gap-1 text-[0.7rem] font-medium ${more ? 'text-accent' : 'text-stone'}`} onClick={() => setMore(true)} aria-haspopup="dialog" aria-expanded={more}>
              <MoreHorizontal className="h-5 w-5" aria-hidden />More
              {msgUnread > 0 && <span className="absolute right-[30%] top-2 h-2 w-2 rounded-full bg-copper" aria-hidden />}
            </button>
          </li>
        </ul>
      </nav>
      {more && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="More">
          <div className="absolute inset-0 bg-obsidian/50 motion-fade" onClick={() => setMore(false)} />
          <div className="motion-sheet absolute inset-x-0 bottom-0 rounded-t-2xl bg-paper p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="mb-2 flex items-center justify-between"><p className="font-serif text-lg">More</p><button className="rounded p-2 hover:bg-ink/5" onClick={() => setMore(false)} aria-label="Close"><X className="h-5 w-5" /></button></div>
            <ul className="grid grid-cols-3 gap-2">
              {[MAIN[4], ...MORE].map(({ to, label, icon: Icon }) => (
                <li key={to}><Link to={to} className="press flex h-20 flex-col items-center justify-center gap-1.5 rounded-lg bg-ivory text-center text-xs font-medium">{<Icon className="h-5 w-5 text-accent" aria-hidden />}{label}{to === '/learn/messages' && msgUnread > 0 ? ` (${msgUnread})` : ''}</Link></li>
              ))}
            </ul>
            <button className="btn btn-outline mt-3 w-full" onClick={out}><LogOut className="h-4 w-4" /> Sign out</button>
          </div>
        </div>
      )}
      <TooltipLayer />
    </div>
  );
}
