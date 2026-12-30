export interface Variant {
  name: string;
  weight: number;
}

export interface VariantResult {
  variant: string;
  exposures: number;
  conversions: number;
  rate: number;
}

export interface Significance {
  z: number;
  pValue: number;
  significant: boolean;
  /** Relative change of treatment over control: (p2 - p1) / p1. */
  lift: number;
}

export interface VariantComparison extends Significance {
  variant: string;
}

const BUCKETS = 10_000;

/** 32-bit FNV-1a hash over UTF-16 code units. Stable across machines and runs. */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Standard normal CDF via the Abramowitz–Stegun erf approximation (error < 1.5e-7). */
export function normalCdf(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-z * z);
  return x >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

/** Two-sided two-proportion z-test with a pooled standard error. */
export function twoProportionZTest(c1: number, n1: number, c2: number, n2: number, alpha = 0.05): Significance {
  if (n1 <= 0 || n2 <= 0) throw new RangeError('both groups need at least one exposure');
  if (c1 < 0 || c2 < 0 || c1 > n1 || c2 > n2) throw new RangeError('conversions must be between 0 and exposures');
  const p1 = c1 / n1;
  const p2 = c2 / n2;
  const pooled = (c1 + c2) / (n1 + n2);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2));
  const lift = p1 === 0 ? (p2 === 0 ? 0 : Infinity) : (p2 - p1) / p1;
  if (se === 0) return { z: 0, pValue: 1, significant: false, lift }; // both 0% or both 100%
  const z = (p2 - p1) / se;
  const pValue = Math.min(1, 2 * (1 - normalCdf(Math.abs(z))));
  return { z, pValue, significant: pValue < alpha, lift };
}

export class Experiment {
  private readonly variants: Variant[];
  private readonly total: number;
  private readonly exposed = new Map<string, string>(); // user -> variant
  private readonly converted = new Set<string>();

  constructor(
    readonly id: string,
    variants: Variant[],
  ) {
    if (variants.length < 2) throw new RangeError('an experiment needs at least two variants');
    const names = new Set<string>();
    for (const v of variants) {
      if (!(v.weight > 0) || !Number.isFinite(v.weight)) throw new RangeError(`bad weight for ${v.name}`);
      if (names.has(v.name)) throw new Error(`duplicate variant ${v.name}`);
      names.add(v.name);
    }
    this.variants = variants.map((v) => ({ ...v }));
    this.total = variants.reduce((s, v) => s + v.weight, 0);
  }

  /** Same user + same experiment id always gives the same variant. No storage needed. */
  assign(userId: string): string {
    // Salting with the experiment id makes assignments independent across experiments.
    const bucket = fnv1a(`${this.id}:${userId}`) % BUCKETS;
    const point = (bucket / BUCKETS) * this.total;
    let cum = 0;
    for (const v of this.variants) {
      cum += v.weight;
      if (point < cum) return v.name;
    }
    return this.variants[this.variants.length - 1]!.name;
  }

  // ---------- L2 ----------

  recordExposure(userId: string): string {
    const existing = this.exposed.get(userId);
    if (existing) return existing;
    const v = this.assign(userId);
    this.exposed.set(userId, v);
    return v;
  }

  recordOutcome(userId: string, success: boolean): void {
    if (!this.exposed.has(userId)) throw new Error(`user ${userId} was not exposed`);
    if (success) this.converted.add(userId); // a user converts at most once
  }

  results(): VariantResult[] {
    const stats = new Map(this.variants.map((v) => [v.name, { exposures: 0, conversions: 0 }]));
    for (const [user, v] of this.exposed) {
      const s = stats.get(v)!;
      s.exposures++;
      if (this.converted.has(user)) s.conversions++;
    }
    return this.variants.map((v) => {
      const s = stats.get(v.name)!;
      return { variant: v.name, ...s, rate: s.exposures === 0 ? 0 : s.conversions / s.exposures };
    });
  }

  // ---------- L3 ----------

  analyze(control: string, alpha = 0.05): VariantComparison[] {
    const res = this.results();
    const c = res.find((r) => r.variant === control);
    if (!c) throw new Error(`unknown variant ${control}`);
    return res
      .filter((r) => r.variant !== control)
      .map((r) => ({
        variant: r.variant,
        ...twoProportionZTest(c.conversions, c.exposures, r.conversions, r.exposures, alpha),
      }));
  }
}
