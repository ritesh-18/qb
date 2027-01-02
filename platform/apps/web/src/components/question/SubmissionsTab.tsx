import { useState } from 'react';
import { formatDistanceToNowStrict, format } from 'date-fns';
import { ArrowLeft, FlaskConical, History, Play } from 'lucide-react';
import { LANGUAGE_LABELS } from '@qbank/shared';
import { useSubmission, useSubmissions } from '@/lib/queries';
import { formatDuration } from '@/lib/utils';
import { Button, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { SubmissionStatusBadge } from '@/components/SubmissionStatusBadge';
import { ResultView } from './ResultView';

function SubmissionDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const s = useSubmission(id);
  return (
    <div className="space-y-4 p-4">
      <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2">
        <ArrowLeft /> All submissions
      </Button>
      {s.isPending ? (
        <Skeleton className="h-40" />
      ) : s.isError ? (
        <ErrorState error={s.error} onRetry={() => s.refetch()} compact />
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {s.data.mode === 'check' ? 'Hidden checks' : s.data.level ? `Run ${s.data.level}` : 'Run'} · {LANGUAGE_LABELS[s.data.language ?? 'ts']} · {format(new Date(s.data.createdAt), 'PPp')}
          </p>
          <ResultView result={s.data} />
          {s.data.stdout && (
            <div>
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">Console output</p>
              <pre className="max-h-64 overflow-auto rounded-[3px] border border-border bg-muted/40 p-3 font-mono text-xs scroll-thin">{s.data.stdout}</pre>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function SubmissionsTab({ questionId }: { questionId: string }) {
  const list = useSubmissions(questionId, 20);
  const [selected, setSelected] = useState<string | null>(null);

  if (selected) return <SubmissionDetail id={selected} onBack={() => setSelected(null)} />;
  if (list.isPending)
    return (
      <div className="space-y-2 p-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-14" />
        ))}
      </div>
    );
  if (list.isError) return <ErrorState error={list.error} onRetry={() => list.refetch()} className="m-4" compact />;
  if (!list.data.length)
    return <EmptyState icon={History} title="No submissions yet" description="Press Run (Ctrl/⌘ + Enter) to test your code." className="m-4" />;

  return (
    <ul className="divide-y divide-border">
      {list.data.map((s) => (
        <li key={s.id}>
          <button type="button" onClick={() => setSelected(s.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/50">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-[3px] bg-muted text-muted-foreground">
              {s.mode === 'check' ? <FlaskConical className="size-4" /> : <Play className="size-4" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">
                {s.level ? `${s.level} · ` : ''}{s.total != null ? `${s.passed ?? 0}/${s.total} tests` : s.mode === 'check' ? 'Hidden checks' : 'Run'}
              </span>
              <span className="block text-xs text-muted-foreground">
                {formatDistanceToNowStrict(new Date(s.createdAt), { addSuffix: true })}
                {s.durationMs != null && ` · ${formatDuration(s.durationMs)}`}
                <span className="font-mono"> · {LANGUAGE_LABELS[s.language ?? 'ts']}</span>
              </span>
            </span>
            <SubmissionStatusBadge status={s.status} />
          </button>
        </li>
      ))}
    </ul>
  );
}
