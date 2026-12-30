import { mean, percentile, sortNumbers } from './stats';
import { IST_OFFSET_MINUTES, dayKey, daysInRange } from './time';

export interface AnalyticsEvent {
  name: string;
  userId: string;
  /** Epoch milliseconds (UTC). */
  ts: number;
  latencyMs: number;
}

export interface DayBucket {
  day: string;
  events: number;
  uniqueUsers: number;
  /** Distinct user ids seen that day, sorted. */
  userIds: string[];
  meanLatencyMs: number | null;
  p50LatencyMs: number | null;
  p95LatencyMs: number | null;
}

export interface AggregateOptions {
  from: string;
  to: string;
  utcOffsetMinutes?: number;
}

/** One bucket per day in [from, to], including days with no events. Events outside the range are ignored. */
export function aggregateDaily(events: readonly AnalyticsEvent[], options: AggregateOptions): DayBucket[] {
  const offset = options.utcOffsetMinutes ?? IST_OFFSET_MINUTES;
  const days = daysInRange(options.from, options.to);
  const groups = new Map<string, AnalyticsEvent[]>(days.map((day) => [day, []]));

  for (const event of events) {
    groups.get(dayKey(event.ts, offset))?.push(event);
  }
  return days.map((day) => buildBucket(day, groups.get(day) ?? []));
}

function buildBucket(day: string, events: AnalyticsEvent[]): DayBucket {
  const latencies = sortNumbers(events.map((e) => e.latencyMs));
  const userIds = [...new Set(events.map((e) => e.userId))].sort();
  return {
    day,
    events: events.length,
    uniqueUsers: userIds.length,
    userIds,
    meanLatencyMs: mean(latencies),
    p50LatencyMs: percentile(latencies, 50),
    p95LatencyMs: percentile(latencies, 95),
  };
}
