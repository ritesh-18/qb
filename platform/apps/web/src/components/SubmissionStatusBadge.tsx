import { CheckCircle2, Clock, Loader2, TimerOff, XCircle, AlertOctagon } from 'lucide-react';
import type { SubmissionStatus } from '@qbank/shared';
import { Badge } from '@/components/ui';

const MAP: Record<SubmissionStatus, { label: string; variant: 'success' | 'destructive' | 'warning' | 'secondary' | 'default'; icon: typeof Clock; spin?: boolean }> = {
  queued: { label: 'queued', variant: 'secondary', icon: Clock },
  running: { label: 'running', variant: 'default', icon: Loader2, spin: true },
  passed: { label: 'passed', variant: 'success', icon: CheckCircle2 },
  failed: { label: 'failed', variant: 'destructive', icon: XCircle },
  error: { label: 'error', variant: 'destructive', icon: AlertOctagon },
  timeout: { label: 'timeout', variant: 'warning', icon: TimerOff },
};

export function SubmissionStatusBadge({ status }: { status: SubmissionStatus }) {
  const m = MAP[status] ?? MAP.error;
  const Icon = m.icon;
  return (
    <Badge variant={m.variant}>
      <Icon className={m.spin ? 'animate-spin' : undefined} />
      {m.label}
    </Badge>
  );
}
