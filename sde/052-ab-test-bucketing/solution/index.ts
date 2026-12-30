import { createHash } from 'node:crypto';

export interface Variant {
  name: string;
  weight: number;
}

export interface Experiment {
  id: string;
  variants: Variant[];
  salt?: string;
}

export interface LayerAssignment {
  experimentId: string;
  variant: string;
}

export interface BucketRange {
  experimentId: string;
  start: number; // inclusive
  end: number; // exclusive
}

export interface SrmResult {
  chiSquare: number;
  degreesOfFreedom: number;
  pValue: number;
  mismatch: boolean;
}

// ---------- L1 ----------

/** Deterministic hash of a string to a number in [0, 1). */
export function hashToUnit(key: string): number {
  const digest = createHash('sha256').update(key).digest();
  return digest.readUInt32BE(0) / 2 ** 32;
}

function validateVariants(variants: Variant[]): number {
  if (variants.length === 0) throw new RangeError('experiment needs at least one variant');
  const names = new Set<string>();
  let total = 0;
  for (const v of variants) {
    if (names.has(v.name)) throw new RangeError(`duplicate variant name: ${v.name}`);
    names.add(v.name);
    if (!Number.isFinite(v.weight) || v.weight < 0) throw new RangeError(`invalid weight for ${v.name}`);
    total += v.weight;
  }
  if (total <= 0) throw new RangeError('total weight must be greater than 0');
  return total;
}

export function assignVariant(experiment: Experiment, userId: string): string {
  const total = validateVariants(experiment.variants);
  // The experiment id (or salt) is part of the key, so experiments are independent.
  const point = hashToUnit(`${experiment.salt ?? experiment.id}:${userId}`) * total;
  let cumulative = 0;
  for (const v of experiment.variants) {
    cumulative += v.weight;
    if (point < cumulative) return v.name;
  }
  // Floating point safety net: return the last variant with a positive weight.
  const last = [...experiment.variants].reverse().find((v) => v.weight > 0);
  return last!.name;
}

// ---------- L2 ----------

export class ExperimentLayer {
  private readonly experiments = new Map<string, { exp: Experiment; start: number; end: number }>();

  constructor(
    readonly id: string,
    readonly totalBuckets = 1000,
  ) {
    if (!Number.isInteger(totalBuckets) || totalBuckets < 1) throw new RangeError('totalBuckets must be an integer >= 1');
  }

  bucketOf(userId: string): number {
    return Math.floor(hashToUnit(`${this.id}:${userId}`) * this.totalBuckets);
  }

  addExperiment(experiment: Experiment, bucketCount: number): BucketRange {
    if (this.experiments.has(experiment.id)) throw new Error(`experiment ${experiment.id} already exists in layer`);
    if (!Number.isInteger(bucketCount) || bucketCount < 1) throw new RangeError('bucketCount must be an integer >= 1');
    validateVariants(experiment.variants);

    // First fit: walk the used ranges in order and take the first gap that is big enough.
    const used = this.ranges();
    let cursor = 0;
    for (const r of used) {
      if (r.start - cursor >= bucketCount) break;
      cursor = r.end;
    }
    if (cursor + bucketCount > this.totalBuckets) throw new RangeError('not enough free space in layer');
    this.experiments.set(experiment.id, { exp: experiment, start: cursor, end: cursor + bucketCount });
    return { experimentId: experiment.id, start: cursor, end: cursor + bucketCount };
  }

  removeExperiment(experimentId: string): boolean {
    return this.experiments.delete(experimentId);
  }

  ranges(): BucketRange[] {
    return [...this.experiments.values()]
      .map(({ exp, start, end }) => ({ experimentId: exp.id, start, end }))
      .sort((a, b) => a.start - b.start);
  }

  assign(userId: string): LayerAssignment | null {
    const bucket = this.bucketOf(userId);
    for (const { exp, start, end } of this.experiments.values()) {
      if (bucket >= start && bucket < end) {
        return { experimentId: exp.id, variant: assignVariant(exp, userId) };
      }
    }
    return null;
  }
}

// ---------- L3 ----------

function lnGamma(x: number): number {
  // Lanczos approximation (g = 7, n = 9).
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x);
  x -= 1;
  let a = c[0]!;
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i]! / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Regularised upper incomplete gamma Q(a, x). */
function gammaQ(a: number, x: number): number {
  if (x <= 0) return 1;
  const gln = lnGamma(a);
  if (x < a + 1) {
    // Series for P(a, x), then Q = 1 - P.
    let sum = 1 / a;
    let term = sum;
    let ap = a;
    for (let n = 0; n < 500; n++) {
      ap += 1;
      term *= x / ap;
      sum += term;
      if (Math.abs(term) < Math.abs(sum) * 1e-15) break;
    }
    return 1 - sum * Math.exp(-x + a * Math.log(x) - gln);
  }
  // Continued fraction for Q(a, x) (modified Lentz).
  const tiny = 1e-300;
  let b = x + 1 - a;
  let c = 1 / tiny;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < tiny) d = tiny;
    c = b + an / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < 1e-15) break;
  }
  return Math.exp(-x + a * Math.log(x) - gln) * h;
}

/** P(X >= x) for a chi-square distribution with `df` degrees of freedom. */
export function chiSquarePValue(x: number, df: number): number {
  if (!Number.isInteger(df) || df < 1) throw new RangeError('df must be an integer >= 1');
  if (x < 0) throw new RangeError('chi-square statistic cannot be negative');
  return Math.min(1, Math.max(0, gammaQ(df / 2, x / 2)));
}

export function srmCheck(
  observed: Record<string, number>,
  expectedWeights: Record<string, number>,
  alpha = 0.001,
): SrmResult {
  const names = Object.keys(expectedWeights);
  if (names.length < 2) throw new RangeError('need at least two variants');
  const observedNames = Object.keys(observed);
  if (observedNames.length !== names.length || !names.every((n) => n in observed)) {
    throw new Error('observed and expected variants do not match');
  }
  let totalWeight = 0;
  for (const n of names) {
    const w = expectedWeights[n]!;
    if (!(w > 0) || !Number.isFinite(w)) throw new RangeError(`weight for ${n} must be > 0`);
    totalWeight += w;
  }
  let totalObserved = 0;
  for (const n of names) {
    const o = observed[n]!;
    if (!Number.isInteger(o) || o < 0) throw new RangeError(`count for ${n} must be a non-negative integer`);
    totalObserved += o;
  }
  if (totalObserved === 0) throw new RangeError('no observations');

  let chiSquare = 0;
  for (const n of names) {
    const expected = (totalObserved * expectedWeights[n]!) / totalWeight;
    chiSquare += (observed[n]! - expected) ** 2 / expected;
  }
  const degreesOfFreedom = names.length - 1;
  const pValue = chiSquarePValue(chiSquare, degreesOfFreedom);
  return { chiSquare, degreesOfFreedom, pValue, mismatch: pValue < alpha };
}
