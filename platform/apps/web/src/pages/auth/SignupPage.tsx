import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { TicketX } from 'lucide-react';
import { SignupSchema, type User } from '@qbank/shared';
import { api, API_BASE, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAuthConfig } from '@/lib/queries';
import { browserTimezone } from '@/lib/utils';
import { Button, buttonVariants, ErrorState, Field, Input, Skeleton } from '@/components/ui';
import { AuthShell, FormError, GoogleIcon } from '@/components/layout/AuthShell';

export default function SignupPage() {
  const { user, setUser } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const code = params.get('invite')?.trim() ?? '';
  const config = useAuthConfig();
  const invite = useQuery({
    queryKey: ['invite', code],
    queryFn: () => api.get<{ valid: boolean; email: string | null }>(`/auth/invite/${encodeURIComponent(code)}`, { skipAuthRedirect: true }),
    enabled: !!code,
    retry: false,
  });

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (invite.data?.email) setEmail(invite.data.email);
  }, [invite.data?.email]);

  const signup = useMutation({
    mutationFn: (body: unknown) => api.post<{ user: User }>('/auth/signup', body, { skipAuthRedirect: true }),
    onSuccess: ({ user: u }) => {
      setUser(u);
      navigate('/dashboard', { replace: true });
    },
  });

  if (user) return <Navigate to="/dashboard" replace />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = { name, email, password, inviteCode: code, timezone: browserTimezone() };
    const parsed = SignupSchema.safeParse(body);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) errs[String(issue.path[0])] ??= issue.message;
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});
    signup.mutate(parsed.data);
  };

  const invalid = !code || invite.data?.valid === false || (invite.isError && (invite.error as { statusCode?: number }).statusCode === 404);

  if (invalid) {
    return (
      <AuthShell title="Invite needed" description="qbank is a private, invite-only practice space.">
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <div className="flex size-12 items-center justify-center rounded-[3px] border border-fail text-fail">
            <TicketX className="size-6" />
          </div>
          <p className="font-medium">{code ? 'This invite is invalid or has expired' : 'You need an invite link to sign up'}</p>
          <p className="text-sm text-muted-foreground">Ask whoever invited you for a fresh link. Invites expire after a couple of weeks and work only once.</p>
          <Link to="/login" className={buttonVariants({ variant: 'outline', className: 'mt-2 w-full' })}>
            I already have an account
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your account"
      description="You've been invited to practise with friends."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">
            Log in
          </Link>
        </>
      }
    >
      {invite.isPending ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-9 w-full" />
            </div>
          ))}
          <Skeleton className="h-9 w-full" />
        </div>
      ) : invite.isError ? (
        <ErrorState error={invite.error} title="Couldn't check your invite" onRetry={() => invite.refetch()} compact />
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormError message={signup.isError ? errorMessage(signup.error) : null} />
          <Field label="Name" htmlFor="name" error={fieldErrors.name}>
            <Input id="name" autoComplete="name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ada Lovelace" />
          </Field>
          <Field label="Email" htmlFor="email" error={fieldErrors.email} hint={invite.data?.email ? 'This invite is for this email address.' : undefined}>
            <Input id="email" type="email" autoComplete="email" value={email} readOnly={!!invite.data?.email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </Field>
          <Field label="Password" htmlFor="password" error={fieldErrors.password} hint="At least 8 characters.">
            <Input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Button type="submit" className="w-full" loading={signup.isPending}>
            Create account
          </Button>
          {config.data?.google && (
            <>
              <div className="relative py-1 text-center text-xs text-muted-foreground">
                <span className="absolute inset-x-0 top-1/2 h-px bg-border" />
                <span className="relative bg-card px-2">or</span>
              </div>
              <Button variant="outline" className="w-full" onClick={() => (window.location.href = `${API_BASE}/auth/google?invite=${encodeURIComponent(code)}`)}>
                <GoogleIcon /> Continue with Google
              </Button>
            </>
          )}
        </form>
      )}
    </AuthShell>
  );
}
