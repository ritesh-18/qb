import { useQuery } from '@tanstack/react-query';
import { Bot } from 'lucide-react';
import type { AiUsageRow } from '@qbank/shared';
import { api } from '@/lib/api';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui';

/** Admin: assistant usage per person over the last 7 days, with an approximate cost. */
export function AiUsageTab() {
  const q = useQuery({
    queryKey: ['admin', 'ai-usage'],
    queryFn: () => api.get<{ users: AiUsageRow[]; provider: string | null; model: string | null }>('/ai/usage'),
    refetchInterval: 30_000,
  });
  if (q.isPending) return <Skeleton className="h-40" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const total = q.data.users.reduce((n, u) => n + u.estCost7d, 0);
  const msgs = q.data.users.reduce((n, u) => n + u.messages7d, 0);
  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-3 border-y border-foreground">
        {[
          ['Provider', q.data.provider ? `${q.data.provider} · ${q.data.model}` : 'off'],
          ['Messages, 7 days', String(msgs)],
          ['Approx. cost, 7 days', `$${total.toFixed(3)}`],
        ].map(([l, v], i) => (
          <div key={l} className={i ? 'border-l border-border px-5 py-4' : 'px-1 py-4'}>
            <dt className="label">{l}</dt>
            <dd className="num mt-1.5 text-xl font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      {q.data.users.length === 0 ? (
        <EmptyState icon={Bot} title="No assistant messages yet" description="Usage shows up here once people start asking." />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="label border-b border-foreground text-left">
              <th className="py-3 pr-4 font-medium">User</th>
              <th className="px-4 py-3 text-right font-medium">Today</th>
              <th className="px-4 py-3 text-right font-medium">7 days</th>
              <th className="px-4 py-3 text-right font-medium">Tokens in / out</th>
              <th className="py-3 pl-4 text-right font-medium">≈ Cost</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dashed divide-border">
            {q.data.users.map((u) => (
              <tr key={u.userId}>
                <td className="py-3 pr-4">
                  <span className="block font-medium">{u.name}</span>
                  <span className="block text-xs text-muted-foreground">{u.email}</span>
                </td>
                <td className="num px-4 py-3 text-right">{u.messagesToday}</td>
                <td className="num px-4 py-3 text-right">{u.messages7d}</td>
                <td className="num px-4 py-3 text-right text-muted-foreground">
                  {u.tokensIn7d.toLocaleString()} / {u.tokensOut7d.toLocaleString()}
                </td>
                <td className="num py-3 pl-4 text-right">${u.estCost7d.toFixed(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="font-mono text-[11.5px] text-muted-foreground">Cost uses AI_PRICE_IN_PER_M / AI_PRICE_OUT_PER_M from the API’s .env; check your provider’s current prices.</p>
    </div>
  );
}
