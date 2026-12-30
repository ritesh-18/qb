import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { RefreshCw } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { useAdminQueue } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, ErrorState, Skeleton } from '@/components/ui';

export function SystemTab() {
  const qc = useQueryClient();
  const q = useAdminQueue();
  const sync = useMutation({
    mutationFn: () => api.post<{ added: number; updated: number; archived: number; total: number }>('/admin/content/sync'),
    onSuccess: (r) => {
      toast.success('Content synced', { description: `${r.added} added · ${r.updated} updated · ${r.archived} archived · ${r.total} total` });
      void qc.invalidateQueries({ queryKey: ['questions'] });
      void qc.invalidateQueries({ queryKey: ['tracks'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const stats = q.data
    ? ([
        ['Waiting', q.data.waiting, q.data.waiting > 10 ? 'text-warning' : ''],
        ['Active', q.data.active, 'text-primary'],
        ['Completed', q.data.completed, ''],
        ['Failed', q.data.failed, q.data.failed > 0 ? 'text-destructive' : ''],
        ['Delayed', q.data.delayed, ''],
        ['Workers', q.data.workers, q.data.workers === 0 ? 'text-destructive' : 'text-success'],
      ] as const)
    : null;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex-row items-start justify-between">
          <div className="space-y-1">
            <CardTitle>Run queue</CardTitle>
            <CardDescription>Refreshes every 5 seconds.</CardDescription>
          </div>
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className={cn('size-2 rounded-[1px]', q.isError ? 'bg-destructive' : 'animate-pulse bg-success')} /> {q.isError ? 'Offline' : 'Live'}
          </span>
        </CardHeader>
        <CardContent>
          {q.isPending ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-20" />
              ))}
            </div>
          ) : q.isError && !q.data ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} compact />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {stats!.map(([label, value, tone]) => (
                <div key={label} className="rounded-[3px] border border-border px-4 py-3.5">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className={cn('mt-1 text-2xl font-semibold tabular-nums', tone)}>{value}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Content</CardTitle>
          <CardDescription>Re-read the question bank from disk and update the database.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={() => sync.mutate()} loading={sync.isPending}>
            {!sync.isPending && <RefreshCw />} Sync content
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
