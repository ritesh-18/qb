// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Labels = Record<string, string>;

export interface HistogramData {
  buckets: { le: number; count: number }[]; // cumulative; the last bucket has le = Infinity
  sum: number;
  count: number;
}

// ---------- L1 ----------

export class Counter {
  inc(value = 1, labels: Labels = {}): void {
    throw new Error('TODO');
  }

  get(labels: Labels = {}): number {
    throw new Error('TODO');
  }
}

export class Gauge {
  set(value: number, labels: Labels = {}): void {
    throw new Error('TODO');
  }

  inc(value = 1, labels: Labels = {}): void {
    throw new Error('TODO');
  }

  dec(value = 1, labels: Labels = {}): void {
    throw new Error('TODO');
  }

  get(labels: Labels = {}): number {
    throw new Error('TODO');
  }
}

// ---------- L2 ----------

export class Histogram {
  observe(value: number, labels: Labels = {}): void {
    throw new Error('TODO');
  }

  get(labels: Labels = {}): HistogramData {
    throw new Error('TODO');
  }

  quantile(q: number, labels: Labels = {}): number {
    throw new Error('TODO');
  }
}

export class Registry {
  constructor() {
    throw new Error('TODO: implement Registry');
  }

  counter(name: string, help: string): Counter {
    throw new Error('TODO');
  }

  gauge(name: string, help: string): Gauge {
    throw new Error('TODO');
  }

  // L2
  histogram(name: string, help: string, buckets: number[]): Histogram {
    throw new Error('TODO');
  }

  // L3
  expose(): string {
    throw new Error('TODO');
  }
}

// ---------- L3 ----------

export interface SlidingWindowOptions {
  windowMs: number;
  now?: () => number;
}

export class SlidingWindowSummary {
  constructor(opts: SlidingWindowOptions) {
    throw new Error('TODO: implement SlidingWindowSummary');
  }

  observe(value: number): void {
    throw new Error('TODO');
  }

  count(): number {
    throw new Error('TODO');
  }

  quantile(q: number): number {
    throw new Error('TODO');
  }

  snapshot(): { count: number; p50: number; p95: number; p99: number } {
    throw new Error('TODO');
  }
}
