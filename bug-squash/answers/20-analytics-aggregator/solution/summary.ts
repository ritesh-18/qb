import type { DayBucket } from './aggregate';

export interface Summary {
  days: number;
  events: number;
  uniqueUsers: number;
  meanLatencyMs: number | null;
  busiestDay: string | null;
}

/** Combines daily buckets into the numbers shown at the top of the weekly dashboard. */
export function summarize(buckets: readonly DayBucket[]): Summary {
  const events = buckets.reduce((n, b) => n + b.events, 0);
  const active = buckets.filter((b) => b.events > 0 && b.meanLatencyMs !== null);

  const meanLatencyMs = events === 0 ? null : active.reduce((sum, b) => sum + b.meanLatencyMs! * b.events, 0) / events;
  const uniqueUsers = new Set(buckets.flatMap((b) => b.userIds)).size;

  let busiestDay: string | null = null;
  let most = 0;
  for (const b of buckets) {
    if (b.events > most) {
      most = b.events;
      busiestDay = b.day;
    }
  }

  return { days: buckets.length, events, uniqueUsers, meanLatencyMs, busiestDay };
}

/** CSV export for the finance team. Empty cells for days with no data. */
export function toCsv(buckets: readonly DayBucket[]): string {
  const cell = (v: number | null) => (v === null ? '' : String(Math.round(v)));
  const rows = buckets.map((b) =>
    [b.day, b.events, b.uniqueUsers, cell(b.meanLatencyMs), cell(b.p50LatencyMs), cell(b.p95LatencyMs)].join(','),
  );
  return ['day,events,unique_users,mean_ms,p50_ms,p95_ms', ...rows].join('\n');
}
