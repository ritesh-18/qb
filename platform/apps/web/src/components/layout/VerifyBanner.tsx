import { MailWarning } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui';

export function VerifyBanner() {
  const { user } = useAuth();
  const resend = useMutation({
    mutationFn: () => api.post('/auth/resend-verification'),
    onSuccess: () => toast.success('Verification email sent', { description: `Check ${user?.email}.` }),
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (!user || user.emailVerified) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-foreground/20 bg-mark/60 px-4 py-2 text-sm text-foreground dark:bg-mark/40">
      <MailWarning className="size-4 shrink-0" />
      <span className="flex-1">Please verify your email address. We sent a link to <strong>{user.email}</strong>.</span>
      <Button size="sm" variant="outline" className="h-7 border-foreground/40 bg-transparent" loading={resend.isPending} onClick={() => resend.mutate()}>
        Resend email
      </Button>
    </div>
  );
}
