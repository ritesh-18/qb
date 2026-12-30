import type { AnalyticsEvent } from './aggregate';

/** One line of the raw event log, as the mobile and web apps send it. */
export interface RawEvent {
  id: string;
  name: string;
  user_id?: string;
  anonymous_id?: string;
  /** ISO 8601, with an offset, e.g. '2026-03-01T23:30:00+05:30'. */
  timestamp: string;
  latency_ms: number;
  user_agent?: string;
}

export interface IngestResult {
  events: AnalyticsEvent[];
  duplicates: number;
  rejected: number;
}

const BOT_AGENT = /bot|crawler|spider|uptime/i;

/** Cleans raw events: drops retried duplicates (same id), bots, and malformed rows. */
export function ingest(raw: readonly RawEvent[]): IngestResult {
  const seen = new Set<string>();
  const events: AnalyticsEvent[] = [];
  let duplicates = 0;
  let rejected = 0;

  for (const r of raw) {
    if (seen.has(r.id)) {
      duplicates++;
      continue;
    }
    seen.add(r.id);

    const ts = Date.parse(r.timestamp);
    const userId = r.user_id ?? r.anonymous_id;
    const isBot = r.user_agent !== undefined && BOT_AGENT.test(r.user_agent);
    if (isBot || Number.isNaN(ts) || !userId || !Number.isFinite(r.latency_ms) || r.latency_ms < 0) {
      rejected++;
      continue;
    }
    events.push({ name: r.name, userId, ts, latencyMs: r.latency_ms });
  }
  return { events, duplicates, rejected };
}
