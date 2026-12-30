// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type CheckStatus = 'up' | 'down';
export type OverallStatus = 'up' | 'degraded' | 'down';
export type CheckFn = () => unknown | Promise<unknown>;

export interface CheckOptions {
  timeoutMs?: number; // L2
  critical?: boolean; // L2, default true
}

export interface CheckResult {
  status: CheckStatus; // what we report (after hysteresis in L3)
  rawStatus: CheckStatus; // what this run actually saw
  critical: boolean;
  durationMs: number;
  error?: string;
}

export interface HealthReport {
  status: OverallStatus;
  timestamp: number;
  checks: Record<string, CheckResult>;
}

export interface AggregatorOptions {
  now?: () => number; // default Date.now
  defaultTimeoutMs?: number; // L2, default 5000
  cacheTtlMs?: number; // L3, default 0 (no cache)
  failureThreshold?: number; // L3, default 1
  successThreshold?: number; // L3, default 1
}

export class HealthAggregator {
  constructor(opts: AggregatorOptions = {}) {
    throw new Error('TODO: implement HealthAggregator');
  }

  register(name: string, fn: CheckFn, opts: CheckOptions = {}): void {
    throw new Error('TODO');
  }

  unregister(name: string): boolean {
    throw new Error('TODO');
  }

  run(): Promise<HealthReport> {
    throw new Error('TODO');
  }
}
