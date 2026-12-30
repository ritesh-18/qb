import { Suspense, useCallback, useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import * as D from '@radix-ui/react-dialog';
import { WifiOff } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useEventStream } from '@/hooks/useEventStream';
import { usePageViewTracking } from '@/hooks/useActivity';
import { SplashScreen } from '@/components/SplashScreen';
import { Button, EmptyState } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { VerifyBanner } from './VerifyBanner';
import { PageFallback } from './PageFallback';
import { CommandBar } from '@/components/terminal/CommandBar';
import { AiPanel } from '@/components/ai/AiPanel';
import { useAiPanel } from '@/hooks/useAi';
import { setSidebarOpen, toggleSidebar, useSidebarOpen } from '@/hooks/useSidebar';
import { cn } from '@/lib/utils';

function ServerDown({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <EmptyState
        icon={WifiOff}
        title="Can't reach qbank right now"
        description={errorMessage(error)}
        className="max-w-md border-solid"
        action={<Button onClick={retry}>Try again</Button>}
      />
    </div>
  );
}

/** Guard: requires a logged-in user (and optionally admin). */
export function RequireAuth({ admin, children }: { admin?: boolean; children: React.ReactNode }) {
  const { user, loading, error, refetch } = useAuth();
  const location = useLocation();
  if (loading) return <SplashScreen />;
  if (error) return <ServerDown error={error} retry={refetch} />;
  const adminArea = location.pathname.startsWith('/admin');
  const next = encodeURIComponent(location.pathname + location.search);
  if (!user) return <Navigate to={`${adminArea ? '/admin/login' : '/login'}?next=${next}`} replace />;
  if (admin && user.role !== 'admin') return <Navigate to={`/admin/login?denied=1&next=${next}`} replace />;
  return <>{children}</>;
}

function Tracking({ navigate }: { navigate: (to: string) => void }) {
  usePageViewTracking();
  useEventStream(true, navigate);
  return null;
}

export function AppLayout() {
  const [drawer, setDrawer] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const go = useCallback((to: string) => navigate(to), [navigate]);
  const fullBleed = location.pathname.startsWith('/q/');

  const sidebarOpen = useSidebarOpen();
  const aiOpen = useAiPanel().open;
  useEffect(() => setDrawer(false), [location.pathname]);
  // Cmd/Ctrl + \ toggles the sidebar (and the drawer on small screens).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '\\' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (window.matchMedia('(min-width: 1024px)').matches) toggleSidebar();
        else setDrawer((d) => !d);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <RequireAuth>
      <Tracking navigate={go} />
      <CommandBar />
      <AiPanel />
      <div className="flex h-dvh overflow-hidden">
        <aside
          aria-hidden={!sidebarOpen}
          inert={!sidebarOpen}
          className={cn(
            'hidden shrink-0 overflow-hidden bg-paper transition-[width] duration-200 ease-out lg:block',
            sidebarOpen ? 'w-60 border-r border-border' : 'w-0',
          )}
        >
          <div className="h-full w-60">
            <Sidebar onClose={() => setSidebarOpen(false)} closeLabel="Hide sidebar" />
          </div>
        </aside>
        <D.Root open={drawer} onOpenChange={setDrawer}>
          <D.Portal>
            <D.Overlay className="fixed inset-0 z-40 bg-[#1a1916]/45 data-[state=open]:animate-fade-in lg:hidden" />
            <D.Content className="fixed inset-y-0 left-0 z-50 w-72 border-r border-border bg-background data-[state=open]:animate-slide-in-left focus:outline-none lg:hidden">
              <D.Title className="sr-only">Navigation</D.Title>
              <D.Description className="sr-only">Main navigation</D.Description>
              <Sidebar onNavigate={() => setDrawer(false)} onClose={() => setDrawer(false)} closeLabel="Close menu" closeIcon="x" />
            </D.Content>
          </D.Portal>
        </D.Root>
        {/* On wide screens the assistant docks to the right and the page makes room for it. */}
        <div className={cn('flex min-w-0 flex-1 flex-col transition-[padding] duration-200', aiOpen && 'lg:pr-[26rem]')}>
          <Topbar onMenu={() => setDrawer(true)} sidebarOpen={sidebarOpen} onShowSidebar={() => setSidebarOpen(true)} />
          <VerifyBanner />
          <main className={fullBleed ? 'min-h-0 flex-1 overflow-hidden' : 'min-h-0 flex-1 overflow-y-auto scroll-thin'} id="main">
            <Suspense fallback={<PageFallback />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
    </RequireAuth>
  );
}
