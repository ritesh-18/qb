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

/** Nearest-rank percentile: the smallest value with at least p% of values at or below it. */
export function percentile(values: number[], p: number): number {
  if (!(p >= 0 && p <= 100)) throw new RangeError('p must be between 0 and 100');
  if (values.length === 0) throw new RangeError('no values');
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1]!;
}

export class MetricsAggregator {
  private readonly byModel = new Map<string, CallEvent[]>();

  record(e: CallEvent): void {
    if (e.endMs < e.startMs) throw new RangeError('endMs is before startMs');
    if (e.firstTokenMs !== undefined && (e.firstTokenMs < e.startMs || e.firstTokenMs > e.endMs)) {
      throw new RangeError('firstTokenMs must be between startMs and endMs');
    }
    if (e.outputTokens !== undefined && (!Number.isInteger(e.outputTokens) || e.outputTokens < 0)) {
      throw new RangeError('outputTokens must be a non-negative integer');
    }
    const list = this.byModel.get(e.model) ?? [];
    list.push({ ...e });
    this.byModel.set(e.model, list);
  }

  models(): string[] {
    return [...this.byModel.keys()].sort();
  }

  private ok(model: string): CallEvent[] {
    return (this.byModel.get(model) ?? []).filter((e) => !e.error);
  }

  // ---------- L1 ----------

  latencyPercentile(model: string, p: number): number | undefined {
    const values = this.ok(model).map((e) => e.endMs - e.startMs);
    if (values.length === 0) {
      percentile([0], p); // still validate p
      return undefined;
    }
    return percentile(values, p);
  }

  summary(model: string): LatencySummary | undefined {
    const values = this.ok(model).map((e) => e.endMs - e.startMs);
    if (values.length === 0) return undefined;
    return {
      count: values.length,
      p50: percentile(values, 50),
      p95: percentile(values, 95),
      p99: percentile(values, 99),
    };
  }

  // ---------- L2 ----------

  ttftPercentile(model: string, p: number): number | undefined {
    const values = this.ok(model)
      .filter((e) => e.firstTokenMs !== undefined)
      .map((e) => e.firstTokenMs! - e.startMs);
    if (values.length === 0) {
      percentile([0], p);
      return undefined;
    }
    return percentile(values, p);
  }

  /** Total tokens / total decode seconds. A ratio of sums, not a mean of ratios. */
  tokensPerSecond(model: string): number | undefined {
    let tokens = 0;
    let ms = 0;
    for (const e of this.ok(model)) {
      if (e.firstTokenMs === undefined || e.outputTokens === undefined) continue;
      const decode = e.endMs - e.firstTokenMs;
      if (decode <= 0) continue;
      tokens += e.outputTokens;
      ms += decode;
    }
    return ms === 0 ? undefined : tokens / (ms / 1000);
  }

  // ---------- L3 ----------

  errorRate(model: string, windowMs: number, nowMs: number): number {
    const inWindow = (this.byModel.get(model) ?? []).filter((e) => e.endMs > nowMs - windowMs && e.endMs <= nowMs);
    if (inWindow.length === 0) return 0;
    return inWindow.filter((e) => e.error).length / inWindow.length;
  }

  /** How fast the error budget is being spent: 1 means exactly on budget. */
  burnRate(model: string, windowMs: number, nowMs: number, slo: number): number {
    if (!(slo > 0 && slo < 1)) throw new RangeError('slo must be between 0 and 1');
    return this.errorRate(model, windowMs, nowMs) / (1 - slo);
  }

  /** Multi-window alert: both the long and the short window must burn fast. */
  checkAlert(model: string, nowMs: number, cfg: AlertConfig): AlertResult {
    if (cfg.shortWindowMs >= cfg.longWindowMs) throw new RangeError('shortWindowMs must be less than longWindowMs');
    const longBurn = this.burnRate(model, cfg.longWindowMs, nowMs, cfg.slo);
    const shortBurn = this.burnRate(model, cfg.shortWindowMs, nowMs, cfg.slo);
    return { firing: longBurn >= cfg.burnThreshold && shortBurn >= cfg.burnThreshold, longBurn, shortBurn };
  }
}
