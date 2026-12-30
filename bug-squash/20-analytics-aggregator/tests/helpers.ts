import type { AnalyticsEvent, DayBucket } from '../src/index';

/** An event at a given IST wall-clock time, e.g. ev('u1', '2026-03-02 10:15', 120). */
export function ev(userId: string, istTime: string, latencyMs = 100, name = 'page_view'): AnalyticsEvent {
  return { name, userId, ts: Date.parse(`${istTime.replace(' ', 'T')}:00+05:30`), latencyMs };
}

/** A hand-built daily bucket, for testing the summary on its own. */
export function bucket(day: string, events: number, userIds: string[], meanLatencyMs: number | null): DayBucket {
  return { day, events, uniqueUsers: userIds.length, userIds, meanLatencyMs, p50LatencyMs: meanLatencyMs, p95LatencyMs: meanLatencyMs };
}
