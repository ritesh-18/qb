import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { Button, buttonVariants, Field, Input } from '@/components/ui';
import { AuthShell, FormError } from '@/components/layout/AuthShell';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const m = useMutation({ mutationFn: () => api.post('/auth/reset-password', { token, password }, { skipAuthRedirect: true }) });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setLocalError('Use at least 8 characters.');
    if (password !== confirm) return setLocalError("The passwords don't match.");
    setLocalError(null);
    m.mutate();
  };

  if (!token) {
    return (
      <AuthShell title="Invalid reset link" description="This link is missing its token.">
        <div className="space-y-4 text-center">
          <KeyRound className="mx-auto size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Request a new reset link and use the newest email.</p>
          <Link to="/forgot-password" className={buttonVariants({ className: 'w-full' })}>
            Request a new link
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" footer={<Link to="/login" className="font-medium text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">Back to log in</Link>}>
      {m.isSuccess ? (
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <CheckCircle2 className="size-10 text-success" />
          <p className="font-medium">Password updated</p>
          <p className="text-sm text-muted-foreground">You can now log in with your new password.</p>
          <Link to="/login" className={buttonVariants({ className: 'mt-2 w-full' })}>
            Log in
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <FormError message={localError ?? (m.isError ? errorMessage(m.error) : null)} />
          <Field label="New password" htmlFor="password" hint="At least 8 characters.">
            <Input id="password" type="password" autoFocus autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Confirm password" htmlFor="confirm">
            <Input id="confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <Button type="submit" className="w-full" loading={m.isPending}>
            Update password
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
