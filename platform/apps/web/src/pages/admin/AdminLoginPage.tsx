import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, KeyRound } from 'lucide-react';
import type { User } from '@qbank/shared';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { SplashScreen } from '@/components/SplashScreen';
import { Spinner } from '@/components/terminal/Spinner';

function safeNext(next: string | null) {
  return next && next.startsWith('/admin') && !next.startsWith('//') && next !== '/admin/login' ? next : '/admin/invites';
}

/** Admin sign-in: a separate door to the admin area. Non-admin accounts are refused and signed out. */
export default function AdminLoginPage() {
  const { user, loading, setUser } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [denied, setDenied] = useState<string | null>(params.get('denied') ? 'This account is not an admin.' : null);
  const next = safeNext(params.get('next'));

  const login = useMutation({
    mutationFn: () => api.post<{ user: User }>('/auth/login', { email: email.trim(), password }, { skipAuthRedirect: true }),
    onSuccess: async ({ user: u }) => {
      if (u.role !== 'admin') {
        // Don't leave a normal user signed in through the admin door.
        await api.post('/auth/logout').catch(() => {});
        setUser(null);
        setDenied(`permission denied: ${u.email} is not in the admins group`);
        return;
      }
      setUser(u);
      navigate(next, { replace: true });
    },
  });

  if (loading) return <SplashScreen />;
  if (user?.role === 'admin') return <Navigate to={next} replace />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setDenied(null);
    login.mutate();
  };
  const err = login.isError ? errorMessage(login.error) : denied;

  return (
    <div className="ruled flex min-h-screen flex-col">
      <header className="flex h-16 items-center justify-between px-6 sm:px-10">
        <Logo />
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-center justify-center px-5 pb-16">
        <div className="w-full max-w-lg">
          <p className="label mb-3 flex items-center gap-2">
            <KeyRound className="size-3.5" /> Restricted · admins only
          </p>
          <form
            onSubmit={submit}
            className="term rounded-[3px] border border-foreground bg-card shadow-[8px_8px_0_0_color-mix(in_oklab,var(--color-foreground)_12%,transparent)]"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-2 text-[11px] text-muted-foreground">
              <span>admin@qbank: ~/admin</span>
              <span>ssh-free since 2026</span>
            </div>
            <div className="space-y-1 px-5 py-5">
              <p className="text-muted-foreground">
                <span className="text-foreground">$</span> sudo qbank admin
              </p>
              <p className="text-muted-foreground">Invite friends, manage users, sync questions.</p>
              <div className="h-3" />
              <label className="flex items-baseline gap-3">
                <span className="w-20 shrink-0 text-ink-2">email:</span>
                <input
                  id="admin-email"
                  type="email"
                  required
                  autoFocus
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@qbank.local"
                  className="min-w-0 flex-1 border-b border-dashed border-foreground/30 bg-transparent py-1 text-foreground caret-brand outline-none placeholder:text-muted-foreground/60 focus:border-foreground"
                />
              </label>
              <label className="flex items-baseline gap-3">
                <span className="w-20 shrink-0 text-ink-2">password:</span>
                <input
                  id="admin-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="min-w-0 flex-1 border-b border-dashed border-foreground/30 bg-transparent py-1 text-foreground caret-brand outline-none placeholder:text-muted-foreground/60 focus:border-foreground"
                />
              </label>
              <div className="h-2" />
              {login.isPending && (
                <p className="animate-line-in text-ink-2">
                  <Spinner className="mr-2 text-brand" />
                  checking credentials…
                </p>
              )}
              {err && !login.isPending && (
                <p role="alert" className="animate-line-in text-fail">
                  ✗ {err}
                </p>
              )}
              {login.isSuccess && !err && <p className="animate-line-in text-pass">✓ access granted</p>}
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
              <Link to="/login" className="flex items-center gap-1.5 text-[12px] text-ink-2 hover:text-foreground">
                <ArrowLeft className="size-3.5" /> member login
              </Link>
              <Button type="submit" loading={login.isPending}>
                Authenticate ↵
              </Button>
            </div>
          </form>
          <p className="mt-5 font-mono text-[11.5px] text-muted-foreground">
            Forgot it? On the server run <span className="text-foreground">SEED_ADMIN_EMAIL=… SEED_ADMIN_PASSWORD=… npm run admin:reset -w @qbank/api</span>, or{' '}
            <Link to="/forgot-password" className="underline underline-offset-2">
              reset by email
            </Link>
            .
          </p>
        </div>
      </main>
    </div>
  );
}
