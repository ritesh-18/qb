import { Trophy } from 'lucide-react';
import { useLeaderboard } from '@/lib/queries';
import { cn, initials } from '@/lib/utils';
import { Badge, Card, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { PageContainer, PageHeader } from '@/components/PageHeader';

const ORD = ['1st', '2nd', '3rd'];
function Rank({ n }: { n: number }) {
  return <span className={cn('num text-sm', n <= 3 ? 'font-medium text-foreground' : 'text-muted-foreground')}>{ORD[n - 1] ?? `${n}th`}</span>;
}

export default function LeaderboardPage() {
  const q = useLeaderboard();
  return (
    <PageContainer className="max-w-4xl">
      <PageHeader title="Leaderboard" description="How everyone's doing. Friendly competition only." />
      {q.isPending ? (
        <Card className="divide-y divide-border">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-5 py-4">
              <Skeleton className="size-5" />
              <Skeleton className="size-8" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </Card>
      ) : q.isError ? (
        <ErrorState error={q.error} title="Couldn't load the leaderboard" onRetry={() => q.refetch()} />
      ) : q.data.length === 0 ? (
        <EmptyState icon={Trophy} title="No one on the board yet" description="Solve a question to get on the board." />
      ) : (
        <div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="label border-b border-foreground text-left">
                  <th className="w-16 py-3 pr-4 font-medium">Rank</th>
                  <th className="px-2 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 text-right font-medium">Solved</th>
                  <th className="px-4 py-3 text-right font-medium">Streak</th>
                  <th className="px-4 py-3 text-right font-medium">Runs / 7d</th>
                  <th className="py-3 pl-4 text-right font-medium" title="AI hints used">Hints</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dashed divide-border">
                {q.data.map((e, i) => (
                  <tr key={e.userId} className={cn('transition-colors hover:bg-accent/50', e.isMe && 'bg-mark/25 hover:bg-mark/35')}>
                    <td className="py-3.5 pr-4">
                      <Rank n={i + 1} />
                    </td>
                    <td className="px-2 py-3">
                      <div className="flex items-center gap-3">
                        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-[3px] text-[12px] font-semibold', e.isMe ? 'bg-foreground text-background' : 'border border-border text-ink-2')}>
                          {initials(e.name)}
                        </span>
                        <span className="text-[15px] font-medium">{e.name}</span>
                        {e.isMe && <Badge>you</Badge>}
                      </div>
                    </td>
                    <td className="num px-4 py-3 text-right text-lg font-medium">{e.solved}</td>
                    <td className="num px-4 py-3 text-right">
                      <span className={e.streak > 0 ? 'text-foreground' : 'text-muted-foreground'}>{e.streak}d</span>
                    </td>
                    <td className="num px-4 py-3 text-right text-muted-foreground">{e.runsThisWeek}</td>
                    <td className="num py-3 pl-4 text-right text-muted-foreground">{e.hintsUsed ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
