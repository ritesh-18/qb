import { format } from 'date-fns';
import { CheckCircle2, ShieldAlert, ShieldCheck, Loader2 } from 'lucide-react';
import type { VerifyReport } from '@qbank/shared';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState } from '@/components/ui';
import { ResultView } from '@/components/question/ResultView';

export function VerifyPanel({ report, running, stale }: { report: VerifyReport | null; running: boolean; stale: boolean }) {
  if (running)
    return (
      <div className="flex flex-col items-center gap-3 rounded-[3px] border border-border py-16 text-center">
        <Loader2 className="size-8 animate-spin text-foreground" />
        <p className="font-medium">Verifying in the sandbox…</p>
        <p className="text-sm text-muted-foreground">Running the reference solution and the starter. This takes 2 to 10 seconds.</p>
      </div>
    );
  if (!report)
    return (
      <EmptyState
        icon={ShieldCheck}
        title="Not verified yet"
        description="Verify runs your tests against the reference solution (it must pass everything) and against the starter (it must fail). Code questions must be verified before publishing."
      />
    );

  return (
    <div className="space-y-5">
      <div className={cn('flex items-start gap-3 rounded-[3px] border-l-[3px] border p-4', report.ok ? 'border-pass bg-pass/8' : 'border-fail bg-fail/6')}>
        {report.ok ? <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success" /> : <ShieldAlert className="mt-0.5 size-5 shrink-0 text-destructive" />}
        <div className="min-w-0 flex-1">
          <p className={cn('font-semibold', report.ok ? 'text-pass' : 'text-fail')}>
            {report.ok ? 'Verified: ready to publish' : 'Verification failed'}
          </p>
          <p className="mt-0.5 text-sm text-muted-foreground">{report.message}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Ran {format(new Date(report.verifiedAt), 'PPp')}
            {stale && ' · You changed the content since, so verify again before publishing.'}
          </p>
        </div>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {report.solution.status === 'passed' && <CheckCircle2 className="size-4 text-success" />}
              Reference solution
            </CardTitle>
            <CardDescription>Must pass every test.</CardDescription>
          </CardHeader>
          <CardContent>
            <ResultView result={report.solution} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {report.starter.status !== 'passed' && <CheckCircle2 className="size-4 text-success" />}
              Starter
            </CardTitle>
            <CardDescription>Must not pass: the tests should catch an unsolved starter.</CardDescription>
          </CardHeader>
          <CardContent>
            <ResultView result={report.starter} title={report.starter.status === 'passed' ? 'The starter passes, so the tests are too weak' : 'The starter fails, as expected'} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
