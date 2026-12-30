import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { ME_KEY, useAuth } from '@/lib/auth';
import { buttonVariants } from '@/components/ui';
import { AuthShell } from '@/components/layout/AuthShell';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { user } = useAuth();
  const qc = useQueryClient();
  const started = useRef(false);
  const m = useMutation({
    mutationFn: () => api.post('/auth/verify-email', { token }, { skipAuthRedirect: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ME_KEY }),
  });

  useEffect(() => {
    if (token && !started.current) {
      started.current = true;
      m.mutate();
    }
  }, [token, m]);

  const next = user ? '/dashboard' : '/login';
  const failed = !token || m.isError;

  return (
    <AuthShell title="Email verification">
      <div className="flex flex-col items-center gap-3 py-2 text-center">
        {failed ? (
          <>
            <XCircle className="size-10 text-destructive" />
            <p className="font-medium">We couldn't verify your email</p>
            <p className="text-sm text-muted-foreground">{token ? errorMessage(m.error) : 'This link is missing its token.'} The link may have expired; you can request a new one from the banner after logging in.</p>
          </>
        ) : m.isSuccess ? (
          <>
            <CheckCircle2 className="size-10 text-success" />
            <p className="font-medium">Your email is verified</p>
            <p className="text-sm text-muted-foreground">Thanks! You'll now get reminders and digests by email.</p>
          </>
        ) : (
          <>
            <Loader2 className="size-10 animate-spin text-foreground" />
            <p className="font-medium">Verifying…</p>
          </>
        )}
        {(failed || m.isSuccess) && (
          <Link to={next} className={buttonVariants({ className: 'mt-2 w-full' })}>
            {user ? 'Go to dashboard' : 'Log in'}
          </Link>
        )}
      </div>
    </AuthShell>
  );
}
