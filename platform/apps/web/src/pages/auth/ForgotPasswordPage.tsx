import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { MailCheck } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { Button, Field, Input } from '@/components/ui';
import { AuthShell, FormError } from '@/components/layout/AuthShell';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const m = useMutation({ mutationFn: () => api.post('/auth/forgot-password', { email: email.trim() }, { skipAuthRedirect: true }) });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    m.mutate();
  };
  return (
    <AuthShell
      title="Reset your password"
      description="We'll email you a link to choose a new one."
      footer={
        <Link to="/login" className="font-medium text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">
          Back to log in
        </Link>
      }
    >
      {m.isSuccess ? (
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <div className="flex size-12 items-center justify-center rounded-[3px] border border-pass text-pass">
            <MailCheck className="size-6" />
          </div>
          <p className="font-medium">Check your inbox</p>
          <p className="text-sm text-muted-foreground">
            If an account exists for <strong className="text-foreground">{email}</strong>, you'll get an email with a reset link shortly.
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <FormError message={m.isError ? errorMessage(m.error) : null} />
          <Field label="Email" htmlFor="email">
            <Input id="email" type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </Field>
          <Button type="submit" className="w-full" loading={m.isPending}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
