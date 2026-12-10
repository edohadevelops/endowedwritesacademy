import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate, RouterProvider, useRouteError, Link } from 'react-router-dom';
import { SiteProvider } from '@/context/SiteContext';
import { AuthProvider } from '@/context/AuthContext';
import { ToastProvider } from '@/components/ui/Toast';
import { PublicLayout } from '@/components/layout/PublicLayout';
import BlogIndex from '@/pages/public/BlogIndex';
import Article from '@/pages/public/Article';
import NotFound from '@/pages/public/NotFound';
import { AcademySessionProvider } from '@/features/academy/ui';

// The admin (and the editor in particular) is split out so readers never download it.
const RequireAdmin = lazy(() => import('@/components/layout/AdminLayout').then((m) => ({ default: m.RequireAdmin })));
const AdminLogin = lazy(() => import('@/pages/admin/AuthPages').then((m) => ({ default: m.AdminLogin })));
const AdminSetup = lazy(() => import('@/pages/admin/AuthPages').then((m) => ({ default: m.AdminSetup })));
const ResetPassword = lazy(() => import('@/pages/admin/AuthPages').then((m) => ({ default: m.ResetPassword })));
const Dashboard = lazy(() => import('@/pages/admin/Dashboard'));
const Posts = lazy(() => import('@/pages/admin/Posts'));
const PostEditor = lazy(() => import('@/pages/admin/PostEditor'));
const PostPreview = lazy(() => import('@/pages/admin/PostPreview'));
const Comments = lazy(() => import('@/pages/admin/Comments'));
const Media = lazy(() => import('@/pages/admin/Media'));
const Categories = lazy(() => import('@/pages/admin/Categories'));
const Settings = lazy(() => import('@/pages/admin/Settings'));
const ImportPage = lazy(() => import('@/pages/admin/Import'));

// The academy: public pages, student app and teaching desk, each in its own chunk.
const P = () => import('@/pages/academy/PublicPages');
const A = () => import('@/pages/academy/AuthPages');
const L = () => import('@/pages/academy/learn/LearnPages');
const W = () => import('@/pages/academy/learn/WorkPages');
const AcademyHome = lazy(() => P().then((m) => ({ default: m.AcademyHome })));
const ProgrammePage = lazy(() => P().then((m) => ({ default: m.ProgrammePage })));
const AboutPage = lazy(() => P().then((m) => ({ default: m.AboutPage })));
const FaqPage = lazy(() => P().then((m) => ({ default: m.FaqPage })));
const ContactPage = lazy(() => P().then((m) => ({ default: m.ContactPage })));
const VerifyCertificate = lazy(() => P().then((m) => ({ default: m.VerifyCertificate })));
const StudentLogin = lazy(() => A().then((m) => ({ default: m.StudentLogin })));
const StudentRegister = lazy(() => A().then((m) => ({ default: m.StudentRegister })));
const ForgotPassword = lazy(() => A().then((m) => ({ default: m.ForgotPassword })));
const EnrolPage = lazy(() => A().then((m) => ({ default: m.EnrolPage })));
const PaymentPage = lazy(() => A().then((m) => ({ default: m.PaymentPage })));
const RequireStudent = lazy(() => import('@/pages/academy/learn/StudentLayout').then((m) => ({ default: m.RequireStudent })));
const LearnHome = lazy(() => L().then((m) => ({ default: m.LearnHome })));
const CoursePage = lazy(() => L().then((m) => ({ default: m.CoursePage })));
const Welcome = lazy(() => L().then((m) => ({ default: m.Welcome })));
const NotificationsPage = lazy(() => L().then((m) => ({ default: m.NotificationsPage })));
const AnnouncementsPage = lazy(() => L().then((m) => ({ default: m.AnnouncementsPage })));
const SettingsPage = lazy(() => L().then((m) => ({ default: m.SettingsPage })));
const ProgressPage = lazy(() => L().then((m) => ({ default: m.ProgressPage })));
const CertificatePage = lazy(() => L().then((m) => ({ default: m.CertificatePage })));
const NotesPage = lazy(() => L().then((m) => ({ default: m.NotesPage })));
const LessonStudio = lazy(() => import('@/pages/academy/learn/LessonStudio'));
const AssignmentsPage = lazy(() => W().then((m) => ({ default: m.AssignmentsPage })));
const AssignmentDetail = lazy(() => W().then((m) => ({ default: m.AssignmentDetail })));
const CommunityPage = lazy(() => W().then((m) => ({ default: m.CommunityPage })));
const ThreadPage = lazy(() => W().then((m) => ({ default: m.ThreadPage })));
const MessagesPage = lazy(() => W().then((m) => ({ default: m.MessagesPage })));
const WritingLab = lazy(() => W().then((m) => ({ default: m.WritingLab })));
const WorkbookPage = lazy(() => W().then((m) => ({ default: m.WorkbookPage })));
const DL = () => import('@/pages/academy/desk/DeskLayout');
const DT = () => import('@/pages/academy/desk/DeskTeach');
const DP = () => import('@/pages/academy/desk/DeskPeople');
const DA = () => import('@/pages/academy/desk/DeskAcademy');
const RequireStaff = lazy(() => DL().then((m) => ({ default: m.RequireStaff })));
const DeskLayout = lazy(() => DL().then((m) => ({ default: m.DeskLayout })));
const DeskOverview = lazy(() => DT().then((m) => ({ default: m.DeskOverview })));
const DeskCohorts = lazy(() => DT().then((m) => ({ default: m.DeskCohorts })));
const DeskCurriculum = lazy(() => DT().then((m) => ({ default: m.DeskCurriculum })));
const DeskLessonEditor = lazy(() => DT().then((m) => ({ default: m.DeskLessonEditor })));
const DeskStudents = lazy(() => DP().then((m) => ({ default: m.DeskStudents })));
const DeskStudent = lazy(() => DP().then((m) => ({ default: m.DeskStudent })));
const DeskAssignments = lazy(() => DP().then((m) => ({ default: m.DeskAssignments })));
const DeskReview = lazy(() => DP().then((m) => ({ default: m.DeskReview })));
const DeskAnnouncements = lazy(() => DP().then((m) => ({ default: m.DeskAnnouncements })));
const DeskPrompts = lazy(() => DP().then((m) => ({ default: m.DeskPrompts })));
const DeskCommunity = lazy(() => DP().then((m) => ({ default: m.DeskCommunity })));
const DeskMessages = lazy(() => DP().then((m) => ({ default: m.DeskMessages })));
const DeskWorkbook = lazy(() => DA().then((m) => ({ default: m.DeskWorkbook })));
const DeskCertificates = lazy(() => DA().then((m) => ({ default: m.DeskCertificates })));
const DeskPayments = lazy(() => DA().then((m) => ({ default: m.DeskPayments })));
const DeskTeam = lazy(() => DA().then((m) => ({ default: m.DeskTeam })));
const DeskSite = lazy(() => DA().then((m) => ({ default: m.DeskSite })));
const DeskActivity = lazy(() => DA().then((m) => ({ default: m.DeskActivity })));
const DI = () => import('@/pages/academy/desk/DeskInsights');
const DeskAnswers = lazy(() => DI().then((m) => ({ default: m.DeskAnswers })));
const DeskLive = lazy(() => DI().then((m) => ({ default: m.DeskLive })));
const DeskReport = lazy(() => DI().then((m) => ({ default: m.DeskReport })));
const LivePage = lazy(() => import('@/pages/academy/learn/LivePages').then((m) => ({ default: m.LivePage })));
const SP = () => import('@/pages/academy/learn/StoryPages');
const StoriesPage = lazy(() => SP().then((m) => ({ default: m.StoriesPage })));
const StoryEditor = lazy(() => SP().then((m) => ({ default: m.StoryEditor })));
const StoryPage = lazy(() => SP().then((m) => ({ default: m.StoryPage })));
const DeskStories = lazy(() => import('@/pages/academy/desk/DeskStories').then((m) => ({ default: m.DeskStories })));
const PS = () => import('@/pages/academy/PublicStories');
const PublicStoriesPage = lazy(() => PS().then((m) => ({ default: m.PublicStoriesPage })));
const PublicStoryPage = lazy(() => PS().then((m) => ({ default: m.PublicStoryPage })));
const MotionLab = import.meta.env.DEV ? lazy(() => import('@/pages/academy/dev/MotionLab')) : null;

const load = (el: ReactNode) => (
  <Suspense fallback={<div className="grid min-h-[50vh] place-items-center text-sm text-stone">Loading…</div>}>{el}</Suspense>
);

function RouteError() {
  const err = useRouteError();
  console.error(err);
  return (
    <div className="container-site py-24">
      <h1 className="font-serif text-3xl">Something went wrong on this page.</h1>
      <p className="mt-3 text-stone">Reload the page to try again. If it keeps happening, let the site administrator know.</p>
      <div className="mt-6 flex gap-3">
        <button className="btn btn-primary" onClick={() => window.location.reload()}>Reload</button>
        <Link to="/blog" className="btn btn-outline">Go to the blog</Link>
      </div>
    </div>
  );
}

const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: load(<AcademyHome />) },
      { path: '/blog', element: <BlogIndex /> },
      { path: '/blog/category/:categorySlug', element: <BlogIndex /> },
      { path: '/blog/tag/:tagSlug', element: <BlogIndex /> },
      { path: '/blog/:slug', element: <Article /> },
      { path: '/courses', element: load(<ProgrammePage />) },
      { path: '/programme', element: <Navigate to="/courses" replace /> },
      { path: '/about', element: load(<AboutPage />) },
      { path: '/faq', element: load(<FaqPage />) },
      { path: '/contact', element: load(<ContactPage />) },
      { path: '/verify/:code?', element: load(<VerifyCertificate />) },
      { path: '/stories', element: load(<PublicStoriesPage />) },
      { path: '/stories/:slug', element: load(<PublicStoryPage />) },
      { path: '/enrol/:cohortId', element: load(<EnrolPage />) },
      { path: '/enrol/:cohortId/pay/:paymentId', element: load(<PaymentPage />) },
      { path: '*', element: <NotFound /> },
    ],
  },
  { path: '/login', element: load(<StudentLogin />), errorElement: <RouteError /> },
  { path: '/register', element: load(<StudentRegister />), errorElement: <RouteError /> },
  { path: '/forgot-password', element: load(<ForgotPassword />), errorElement: <RouteError /> },
  {
    path: '/learn',
    element: load(<RequireStudent />),
    errorElement: <RouteError />,
    children: [
      { index: true, element: load(<LearnHome />) },
      { path: 'welcome', element: load(<Welcome />) },
      { path: 'course', element: load(<CoursePage />) },
      { path: 'lesson/:lessonId', element: load(<LessonStudio />) },
      { path: 'assignments', element: load(<AssignmentsPage />) },
      { path: 'assignments/:assignmentId', element: load(<AssignmentDetail />) },
      { path: 'community', element: load(<CommunityPage />) },
      { path: 'community/:threadId', element: load(<ThreadPage />) },
      { path: 'messages', element: load(<MessagesPage />) },
      { path: 'workbook', element: load(<WorkbookPage />) },
      { path: 'writing', element: load(<WritingLab />) },
      { path: 'progress', element: load(<ProgressPage />) },
      { path: 'notes', element: load(<NotesPage />) },
      { path: 'announcements', element: load(<AnnouncementsPage />) },
      { path: 'notifications', element: load(<NotificationsPage />) },
      { path: 'settings', element: load(<SettingsPage />) },
      { path: 'certificate', element: load(<CertificatePage />) },
      { path: 'live', element: load(<LivePage />) },
      { path: 'stories', element: load(<StoriesPage />) },
      { path: 'stories/new', element: load(<StoryEditor />) },
      { path: 'stories/:storyId', element: load(<StoryPage />) },
      { path: 'stories/:storyId/edit', element: load(<StoryEditor />) },
      { path: '*', element: <Navigate to="/learn" replace /> },
    ],
  },
  {
    path: '/desk',
    element: load(<RequireStaff><DeskLayout /></RequireStaff>),
    errorElement: <RouteError />,
    children: [
      { index: true, element: load(<DeskOverview />) },
      { path: 'cohorts', element: load(<DeskCohorts />) },
      { path: 'curriculum', element: load(<DeskCurriculum />) },
      { path: 'lessons/:lessonId', element: load(<DeskLessonEditor />) },
      { path: 'students', element: load(<DeskStudents />) },
      { path: 'students/:studentId', element: load(<DeskStudent />) },
      { path: 'review', element: load(<DeskAssignments />) },
      { path: 'review/:assignmentId', element: load(<DeskReview />) },
      { path: 'announcements', element: load(<DeskAnnouncements />) },
      { path: 'prompts', element: load(<DeskPrompts />) },
      { path: 'community', element: load(<DeskCommunity />) },
      { path: 'community/:threadId', element: load(<ThreadPage />) },
      { path: 'messages', element: load(<DeskMessages />) },
      { path: 'workbook', element: load(<DeskWorkbook />) },
      { path: 'certificates', element: load(<DeskCertificates />) },
      { path: 'payments', element: load(<DeskPayments />) },
      { path: 'team', element: load(<DeskTeam />) },
      { path: 'site', element: load(<DeskSite />) },
      { path: 'activity', element: load(<DeskActivity />) },
      { path: 'answers', element: load(<DeskAnswers />) },
      { path: 'live', element: load(<DeskLive />) },
      { path: 'report', element: load(<DeskReport />) },
      { path: 'stories', element: load(<DeskStories />) },
      { path: 'stories/:storyId', element: load(<StoryPage />) },
      { path: '*', element: <Navigate to="/desk" replace /> },
    ],
  },
  // Lessons open full-screen for staff previews too.
  { path: '/desk/preview/:lessonId', element: load(<RequireStaff><LessonStudio /></RequireStaff>), errorElement: <RouteError /> },
  ...(MotionLab ? [{ path: '/dev/motion', element: load(<MotionLab />) }] : []),
  { path: '/admin/login', element: load(<AdminLogin />), errorElement: <RouteError /> },
  { path: '/admin/setup', element: load(<AdminSetup />), errorElement: <RouteError /> },
  { path: '/admin/reset-password', element: load(<ResetPassword />), errorElement: <RouteError /> },
  {
    path: '/admin',
    element: load(<RequireAdmin />),
    errorElement: <RouteError />,
    children: [
      { index: true, element: load(<Dashboard />) },
      { path: 'posts', element: load(<Posts />) },
      { path: 'posts/new', element: load(<PostEditor />) },
      { path: 'posts/:id/edit', element: load(<PostEditor />) },
      { path: 'comments', element: load(<Comments />) },
      { path: 'media', element: load(<Media />) },
      { path: 'categories', element: load(<Categories />) },
      { path: 'settings', element: load(<Settings />) },
      { path: 'import', element: load(<ImportPage />) },
    ],
  },
  // Outside the admin layout (full-page reader view), but still admin-only.
  { path: '/admin/posts/:id/preview', element: load(<RequireAdminPlain><PostPreview /></RequireAdminPlain>), errorElement: <RouteError /> },
]);

function RequireAdminPlain({ children }: { children: ReactNode }) {
  return <AdminGate>{children}</AdminGate>;
}
const AdminGate = lazy(() => import('@/components/layout/AdminGate'));

export default function App() {
  return (
    <SiteProvider>
      <AuthProvider>
        <AcademySessionProvider>
          <ToastProvider>
            <RouterProvider router={router} />
          </ToastProvider>
        </AcademySessionProvider>
      </AuthProvider>
    </SiteProvider>
  );
}
