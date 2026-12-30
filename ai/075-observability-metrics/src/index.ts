// Write your solution here. Keep exported names and signatures.

export interface CallEvent {
  model: string;
  startMs: number;
  endMs: number;
  /** L2: when the first token arrived. */
  firstTokenMs?: number;
  /** L2: number of generated tokens. */
  outputTokens?: number;
  error?: boolean;
}

export interface LatencySummary {
  count: number;
  p50: number;
  p95: number;
  p99: number;
}

export interface AlertConfig {
  /** Target success ratio, for example 0.99. */
  slo: number;
  longWindowMs: number;
  shortWindowMs: number;
  burnThreshold: number;
}

export interface AlertResult {
  firing: boolean;
  longBurn: number;
  shortBurn: number;
}

// L1
export function percentile(values: number[], p: number): number {
  throw new Error('TODO');
}

export class MetricsAggregator {
  // L1
  record(e: CallEvent): void {
    throw new Error('TODO');
  }

  models(): string[] {
    throw new Error('TODO');
  }

  latencyPercentile(model: string, p: number): number | undefined {
    throw new Error('TODO');
  }

  summary(model: string): LatencySummary | undefined {
    throw new Error('TODO');
  }

  // L2
  ttftPercentile(model: string, p: number): number | undefined {
    throw new Error('TODO');
  }

  tokensPerSecond(model: string): number | undefined {
    throw new Error('TODO');
  }

  // L3
  errorRate(model: string, windowMs: number, nowMs: number): number {
    throw new Error('TODO');
  }

  burnRate(model: string, windowMs: number, nowMs: number, slo: number): number {
    throw new Error('TODO');
  }

  checkAlert(model: string, nowMs: number, cfg: AlertConfig): AlertResult {
    throw new Error('TODO');
  }
}
