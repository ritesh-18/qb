import { Link } from 'react-router';
import { useAuth } from '@/lib/auth';
import { buttonVariants } from '@/components/ui';
import { LogoMark } from '@/components/Logo';

export default function NotFoundPage({ inApp }: { inApp?: boolean }) {
  const { user } = useAuth();
  return (
    <div className={inApp ? 'flex min-h-[70vh] items-center justify-center p-6' : 'flex min-h-screen items-center justify-center p-6'}>
      <div className="flex max-w-md flex-col items-center text-center">
        {!inApp && <LogoMark className="mb-8 size-9" />}
        <p className="font-mono text-sm font-medium text-fail">✗ 404 · not found</p>
        <h1 className="display mt-3 text-[2.2rem]">This page doesn’t exist</h1>
        <p className="mt-2 text-sm text-muted-foreground">The link may be broken, or the page may have moved.</p>
        <div className="mt-6 flex gap-2">
          <Link to={user ? '/dashboard' : '/'} className={buttonVariants()}>
            {user ? 'Back to dashboard' : 'Go home'}
          </Link>
          {user && (
            <Link to="/tracks" className={buttonVariants({ variant: 'outline' })}>
              Browse tracks
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
