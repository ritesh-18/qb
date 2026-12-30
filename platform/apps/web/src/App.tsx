import { lazy, Suspense } from 'react';
import { createBrowserRouter, Outlet } from 'react-router';
import { Toaster } from 'sonner';
import { AppLayout, RequireAuth } from '@/components/layout/AppLayout';
import { SplashScreen } from '@/components/SplashScreen';
import { AuthProvider } from '@/lib/auth';
import { TooltipProvider } from '@/components/ui';
import { useTheme } from '@/hooks/useTheme';
import LandingPage from '@/pages/LandingPage';
import LoginPage from '@/pages/auth/LoginPage';
import NotFoundPage from '@/pages/NotFoundPage';

const SignupPage = lazy(() => import('@/pages/auth/SignupPage'));
const ForgotPasswordPage = lazy(() => import('@/pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/pages/auth/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('@/pages/auth/VerifyEmailPage'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const TracksPage = lazy(() => import('@/pages/TracksPage'));
const TrackPage = lazy(() => import('@/pages/TrackPage'));
const QuestionPage = lazy(() => import('@/pages/question/QuestionPage'));
const CalendarPage = lazy(() => import('@/pages/CalendarPage'));
const LeaderboardPage = lazy(() => import('@/pages/LeaderboardPage'));
const ActivityPage = lazy(() => import('@/pages/ActivityPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const AdminPage = lazy(() => import('@/pages/admin/AdminPage'));
const AdminLoginPage = lazy(() => import('@/pages/admin/AdminLoginPage'));
const AdminInvitesPage = lazy(() => import('@/pages/admin/AdminInvitesPage'));
const MyQuestionsPage = lazy(() => import('@/pages/authoring/MyQuestionsPage'));
const QuestionEditorPage = lazy(() => import('@/pages/authoring/QuestionEditorPage'));
const InterviewLobbyPage = lazy(() => import('@/pages/interview/InterviewLobbyPage'));
const InterviewRoomPage = lazy(() => import('@/pages/interview/InterviewRoomPage'));

function ThemedToaster() {
  const { theme } = useTheme();
  return <Toaster theme={theme} position="bottom-right" richColors closeButton />;
}

function Root() {
  return (
    <AuthProvider>
      <TooltipProvider delayDuration={300}>
        <Suspense fallback={<SplashScreen />}>
          <Outlet />
        </Suspense>
        <ThemedToaster />
      </TooltipProvider>
    </AuthProvider>
  );
}

export const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      { path: '/', element: <LandingPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/admin/login', element: <AdminLoginPage /> },
      { path: '/signup', element: <SignupPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/verify-email', element: <VerifyEmailPage /> },
      {
        element: <AppLayout />,
        children: [
          { path: '/dashboard', element: <DashboardPage /> },
          { path: '/tracks', element: <TracksPage /> },
          { path: '/tracks/:track', element: <TrackPage /> },
          { path: '/q/:track/:slug', element: <QuestionPage /> },
          { path: '/interview', element: <InterviewLobbyPage /> },
          { path: '/interview/:id', element: <InterviewRoomPage /> },
          { path: '/calendar', element: <CalendarPage /> },
          { path: '/leaderboard', element: <LeaderboardPage /> },
          { path: '/activity', element: <ActivityPage /> },
          { path: '/settings', element: <SettingsPage /> },
          { path: '/create', element: <MyQuestionsPage /> },
          { path: '/create/new', element: <QuestionEditorPage /> },
          { path: '/create/:track/:slug', element: <QuestionEditorPage /> },
          {
            path: '/admin',
            element: (
              <RequireAuth admin>
                <AdminPage />
              </RequireAuth>
            ),
          },
          {
            path: '/admin/invites',
            element: (
              <RequireAuth admin>
                <AdminInvitesPage />
              </RequireAuth>
            ),
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
