export type Labels = Record<string, string>;

export interface HistogramData {
  buckets: { le: number; count: number }[]; // cumulative; the last bucket has le = Infinity
  sum: number;
  count: number;
}

const NAME_RE = /^[a-zA-Z_:][a-zA-Z0-9_:]*$/;
const LABEL_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

function labelKey(labels: Labels): string {
  for (const k of Object.keys(labels)) {
    if (!LABEL_RE.test(k) || k === 'le') throw new Error(`invalid label name: ${k}`);
  }
  // Sorted so that {a, b} and {b, a} are the same series.
  return JSON.stringify(Object.entries(labels).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

function escapeLabelValue(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function formatLabels(pairs: [string, string][]): string {
  if (pairs.length === 0) return '';
  return `{${pairs.map(([k, v]) => `${k}="${escapeLabelValue(v)}"`).join(',')}}`;
}

function formatNumber(n: number): string {
  if (n === Infinity) return '+Inf';
  if (n === -Infinity) return '-Inf';
  return String(n);
}

abstract class Metric {
  abstract readonly type: 'counter' | 'gauge' | 'histogram';
  constructor(
    readonly name: string,
    readonly help: string,
  ) {}
  abstract lines(): string[];
}

// ---------- L1 ----------

export class Counter extends Metric {
  readonly type = 'counter';
  private readonly series = new Map<string, number>();

  inc(value = 1, labels: Labels = {}): void {
    if (!Number.isFinite(value) || value < 0) throw new RangeError('counter can only increase');
    const key = labelKey(labels);
    this.series.set(key, (this.series.get(key) ?? 0) + value);
  }

  get(labels: Labels = {}): number {
    return this.series.get(labelKey(labels)) ?? 0;
  }

  lines(): string[] {
    return [...this.series].map(([k, v]) => `${this.name}${formatLabels(JSON.parse(k))} ${formatNumber(v)}`);
  }
}

export class Gauge extends Metric {
  readonly type = 'gauge';
  private readonly series = new Map<string, number>();

  set(value: number, labels: Labels = {}): void {
    if (Number.isNaN(value)) throw new RangeError('gauge value cannot be NaN');
    this.series.set(labelKey(labels), value);
  }

  inc(value = 1, labels: Labels = {}): void {
    this.set(this.get(labels) + value, labels);
  }

  dec(value = 1, labels: Labels = {}): void {
    this.set(this.get(labels) - value, labels);
  }

  get(labels: Labels = {}): number {
    return this.series.get(labelKey(labels)) ?? 0;
  }

  lines(): string[] {
    return [...this.series].map(([k, v]) => `${this.name}${formatLabels(JSON.parse(k))} ${formatNumber(v)}`);
  }
}

// ---------- L2 ----------

interface HistSeries {
  counts: number[]; // per bucket, NOT cumulative; last slot is +Inf
  sum: number;
  count: number;
}

export class Histogram extends Metric {
  readonly type = 'histogram';
  private readonly series = new Map<string, HistSeries>();
  readonly bounds: number[];

  constructor(name: string, help: string, buckets: number[]) {
    super(name, help);
    if (buckets.length === 0) throw new RangeError('need at least one bucket');
    for (let i = 0; i < buckets.length; i++) {
      if (!Number.isFinite(buckets[i]!)) throw new RangeError('bucket bounds must be finite');
      if (i > 0 && buckets[i]! <= buckets[i - 1]!) throw new RangeError('buckets must be strictly increasing');
    }
    this.bounds = [...buckets];
  }

  private seriesFor(labels: Labels, create: boolean): HistSeries | undefined {
    const key = labelKey(labels);
    let s = this.series.get(key);
    if (!s && create) {
      s = { counts: new Array(this.bounds.length + 1).fill(0), sum: 0, count: 0 };
      this.series.set(key, s);
    }
    return s;
  }

  observe(value: number, labels: Labels = {}): void {
    if (Number.isNaN(value)) throw new RangeError('cannot observe NaN');
    const s = this.seriesFor(labels, true)!;
    // First bucket whose upper bound is >= value (bounds are inclusive, like Prometheus "le").
    let lo = 0;
    let hi = this.bounds.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.bounds[mid]! >= value) hi = mid;
      else lo = mid + 1;
    }
    s.counts[lo]!++;
    s.sum += value;
    s.count++;
  }

  get(labels: Labels = {}): HistogramData {
    const s = this.seriesFor(labels, false);
    let cumulative = 0;
    const buckets = [...this.bounds, Infinity].map((le, i) => {
      cumulative += s ? s.counts[i]! : 0;
      return { le, count: cumulative };
    });
    return { buckets, sum: s?.sum ?? 0, count: s?.count ?? 0 };
  }

  /** Same estimate as PromQL histogram_quantile: linear interpolation inside the bucket. */
  quantile(q: number, labels: Labels = {}): number {
    if (!(q >= 0 && q <= 1)) throw new RangeError('q must be between 0 and 1');
    const { buckets, count } = this.get(labels);
    if (count === 0) return NaN;
    const rank = q * count;
    const i = buckets.findIndex((b) => b.count >= rank);
    if (i === buckets.length - 1) return this.bounds[this.bounds.length - 1]!; // landed in +Inf
    const upper = buckets[i]!.le;
    const lower = i === 0 ? Math.min(0, upper) : buckets[i - 1]!.le;
    const prev = i === 0 ? 0 : buckets[i - 1]!.count;
    const inBucket = buckets[i]!.count - prev;
    if (inBucket === 0) return lower;
    return lower + ((upper - lower) * (rank - prev)) / inBucket;
  }

  lines(): string[] {
    const out: string[] = [];
    for (const [k] of this.series) {
      const pairs = JSON.parse(k) as [string, string][];
      const data = this.get(Object.fromEntries(pairs));
      for (const b of data.buckets) {
        out.push(`${this.name}_bucket${formatLabels([...pairs, ['le', formatNumber(b.le)]])} ${b.count}`);
      }
      out.push(`${this.name}_sum${formatLabels(pairs)} ${formatNumber(data.sum)}`);
      out.push(`${this.name}_count${formatLabels(pairs)} ${data.count}`);
    }
    return out;
  }
}

export class Registry {
  private readonly metrics = new Map<string, Metric>();

  private register<M extends Metric>(name: string, type: Metric['type'], make: () => M): M {
    if (!NAME_RE.test(name)) throw new Error(`invalid metric name: ${name}`);
    const existing = this.metrics.get(name);
    if (existing) {
      if (existing.type !== type) throw new Error(`metric ${name} already registered as ${existing.type}`);
      return existing as M;
    }
    const m = make();
    this.metrics.set(name, m);
    return m;
  }

  counter(name: string, help: string): Counter {
    return this.register(name, 'counter', () => new Counter(name, help));
  }

  gauge(name: string, help: string): Gauge {
    return this.register(name, 'gauge', () => new Gauge(name, help));
  }

  histogram(name: string, help: string, buckets: number[]): Histogram {
    return this.register(name, 'histogram', () => new Histogram(name, help, buckets));
  }

  // L3
  expose(): string {
    let out = '';
    for (const m of this.metrics.values()) {
      out += `# HELP ${m.name} ${m.help.replace(/\\/g, '\\\\').replace(/\n/g, '\\n')}\n`;
      out += `# TYPE ${m.name} ${m.type}\n`;
      for (const line of m.lines()) out += `${line}\n`;
    }
    return out;
  }
}

// ---------- L3 ----------

export interface SlidingWindowOptions {
  windowMs: number;
  now?: () => number;
}

export class SlidingWindowSummary {
  private samples: { t: number; v: number }[] = [];
  private head = 0; // index of the oldest live sample; avoids O(n) shift()
  private readonly windowMs: number;
  private readonly now: () => number;

  constructor(opts: SlidingWindowOptions) {
    if (!(opts.windowMs > 0)) throw new RangeError('windowMs must be > 0');
    this.windowMs = opts.windowMs;
    this.now = opts.now ?? Date.now;
  }

  private prune(): void {
    const cutoff = this.now() - this.windowMs;
    while (this.head < this.samples.length && this.samples[this.head]!.t <= cutoff) this.head++;
    if (this.head > 1024 && this.head * 2 > this.samples.length) {
      this.samples = this.samples.slice(this.head);
      this.head = 0;
    }
  }

  observe(value: number): void {
    if (Number.isNaN(value)) throw new RangeError('cannot observe NaN');
    this.samples.push({ t: this.now(), v: value });
    this.prune();
  }

  count(): number {
    this.prune();
    return this.samples.length - this.head;
  }

  /** Exact nearest-rank quantile over the samples inside the window. */
  quantile(q: number): number {
    if (!(q >= 0 && q <= 1)) throw new RangeError('q must be between 0 and 1');
    this.prune();
    const values = this.samples.slice(this.head).map((s) => s.v).sort((a, b) => a - b);
    if (values.length === 0) return NaN;
    const idx = Math.max(0, Math.ceil(q * values.length) - 1);
    return values[idx]!;
  }

  snapshot(): { count: number; p50: number; p95: number; p99: number } {
    return { count: this.count(), p50: this.quantile(0.5), p95: this.quantile(0.95), p99: this.quantile(0.99) };
  }
}
