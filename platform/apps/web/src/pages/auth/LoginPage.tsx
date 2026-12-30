import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import type { User } from '@qbank/shared';
import { api, API_BASE, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAuthConfig } from '@/lib/queries';
import { Button, Field, Input } from '@/components/ui';
import { AuthShell, FormError, GoogleIcon } from '@/components/layout/AuthShell';
import { SplashScreen } from '@/components/SplashScreen';

const GOOGLE_ERRORS: Record<string, string> = {
  invite_required: 'You need an invite to join. Ask a friend for an invite link.',
  disabled: 'This account has been disabled.',
  google_failed: 'Google sign-in failed. Please try again.',
};

function safeNext(next: string | null) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
}

export default function LoginPage() {
  const { user, loading, setUser } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const config = useAuthConfig();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const next = safeNext(params.get('next'));
  const oauthError = params.get('error');

  const login = useMutation({
    mutationFn: () => api.post<{ user: User }>('/auth/login', { email: email.trim(), password }, { skipAuthRedirect: true }),
    onSuccess: ({ user }) => {
      setUser(user);
      navigate(next, { replace: true });
    },
  });

  if (loading) return <SplashScreen />;
  if (user) return <Navigate to={next} replace />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    login.mutate();
  };

  return (
    <AuthShell
      title="Welcome back"
      description="Log in to keep your streak going."
      footer={
        <>
          New here? qbank is invite-only. Ask a friend for an invite link.
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <FormError message={oauthError ? (GOOGLE_ERRORS[oauthError] ?? oauthError.replace(/_/g, ' ')) : null} />
        <FormError message={login.isError ? errorMessage(login.error) : null} />
        <Field label="Email" htmlFor="email">
          <Input id="email" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        </Field>
        <Field label="Password" htmlFor="password">
          <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-xs font-medium text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" className="w-full" loading={login.isPending}>
          Log in
        </Button>
        {config.data?.google && (
          <>
            <div className="relative py-1 text-center text-xs text-muted-foreground">
              <span className="absolute inset-x-0 top-1/2 h-px bg-border" />
              <span className="relative bg-card px-2">or</span>
            </div>
            <Button variant="outline" className="w-full" onClick={() => (window.location.href = `${API_BASE}/auth/google`)}>
              <GoogleIcon /> Continue with Google
            </Button>
          </>
        )}
      </form>
    </AuthShell>
  );
}
