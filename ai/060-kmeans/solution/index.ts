export type Point = number[];

export interface KMeansOptions {
  /** Random number generator returning values in [0, 1). */
  rng: () => number;
  /** L2: 'kmeans++'. Default 'random'. */
  init?: 'random' | 'kmeans++';
  /** Default 100. */
  maxIter?: number;
  /** L2: stop when no centroid moves more than this (Euclidean). Default 0. */
  tol?: number;
  /** L2: run this many times and keep the lowest inertia. Default 1. */
  nInit?: number;
}

export interface KMeansResult {
  centroids: Point[];
  labels: number[];
  inertia: number;
  iterations: number;
  converged: boolean;
}

export interface ElbowPoint {
  k: number;
  inertia: number;
}

const sqDist = (a: Point, b: Point) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i]! - b[i]!) ** 2;
  return s;
};

function checkPoints(points: Point[]) {
  if (points.length === 0) throw new RangeError('no points');
  const d = points[0]!.length;
  if (d === 0 || points.some((p) => p.length !== d)) throw new RangeError('points must share a non-zero dimension');
}

function checkK(points: Point[], k: number) {
  checkPoints(points);
  if (!Number.isInteger(k) || k < 1 || k > points.length) throw new RangeError(`k must be an integer in [1, ${points.length}]`);
}

/** Index of the nearest centroid; ties go to the lower index. */
function nearest(p: Point, centroids: Point[]): [number, number] {
  let best = 0, bestD = Infinity;
  centroids.forEach((c, j) => {
    const d = sqDist(p, c);
    if (d < bestD) { bestD = d; best = j; }
  });
  return [best, bestD];
}

// ---------- L1 ----------

export function initRandom(points: Point[], k: number, rng: () => number): number[] {
  checkK(points, k);
  const chosen: number[] = [];
  const seen = new Set<number>();
  while (chosen.length < k) {
    const i = Math.floor(rng() * points.length);
    if (seen.has(i)) continue; // draw again until we have k distinct indices
    seen.add(i);
    chosen.push(i);
  }
  return chosen;
}

function lloyd(points: Point[], init: Point[], maxIter: number, tol: number): KMeansResult {
  const d = points[0]!.length;
  let centroids = init.map((c) => [...c]);
  let iterations = 0;
  let converged = false;
  for (let iter = 1; iter <= maxIter; iter++) {
    iterations = iter;
    const labels = points.map((p) => nearest(p, centroids)[0]);
    const sums = centroids.map(() => new Array<number>(d).fill(0));
    const counts = new Array<number>(centroids.length).fill(0);
    points.forEach((p, i) => {
      const j = labels[i]!;
      counts[j]!++;
      for (let t = 0; t < d; t++) sums[j]![t]! += p[t]!;
    });
    // An empty cluster keeps its previous centroid instead of becoming NaN.
    const next = centroids.map((c, j) => (counts[j] === 0 ? [...c] : sums[j]!.map((s) => s / counts[j]!)));
    const shift = Math.max(...next.map((c, j) => Math.sqrt(sqDist(c, centroids[j]!))));
    centroids = next;
    if (shift <= tol) { converged = true; break; }
  }
  let inertia = 0;
  const labels = points.map((p) => {
    const [j, dist] = nearest(p, centroids);
    inertia += dist;
    return j;
  });
  return { centroids, labels, inertia, iterations, converged };
}

export function kmeans(points: Point[], k: number, opts: KMeansOptions): KMeansResult {
  checkK(points, k);
  const { rng, init = 'random', maxIter = 100, tol = 0, nInit = 1 } = opts;
  if (!Number.isInteger(maxIter) || maxIter < 1) throw new RangeError('maxIter must be an integer >= 1');
  if (!Number.isInteger(nInit) || nInit < 1) throw new RangeError('nInit must be an integer >= 1');
  let best: KMeansResult | undefined;
  for (let run = 0; run < nInit; run++) {
    const idx = init === 'kmeans++' ? initPlusPlus(points, k, rng) : initRandom(points, k, rng);
    const result = lloyd(points, idx.map((i) => points[i]!), maxIter, tol);
    if (!best || result.inertia < best.inertia) best = result;
  }
  return best!;
}

// ---------- L2 ----------

export function initPlusPlus(points: Point[], k: number, rng: () => number): number[] {
  checkK(points, k);
  const chosen = [Math.floor(rng() * points.length)];
  const d2 = points.map((p) => sqDist(p, points[chosen[0]!]!));
  while (chosen.length < k) {
    const total = d2.reduce((s, v) => s + v, 0);
    if (total === 0) throw new RangeError('fewer distinct points than k');
    // Pick a point with probability proportional to its squared distance to the nearest chosen centre.
    const r = rng() * total;
    let cum = 0;
    let pick = -1;
    for (let i = 0; i < points.length; i++) {
      if (d2[i] === 0) continue;
      pick = i;
      cum += d2[i]!;
      if (r < cum) break;
    }
    chosen.push(pick);
    points.forEach((p, i) => { d2[i] = Math.min(d2[i]!, sqDist(p, points[pick]!)); });
  }
  return chosen;
}

// ---------- L3 ----------

export function silhouetteScore(points: Point[], labels: number[]): number {
  checkPoints(points);
  if (labels.length !== points.length) throw new RangeError('labels and points differ in length');
  const clusters = new Map<number, number[]>();
  labels.forEach((l, i) => {
    const list = clusters.get(l) ?? [];
    list.push(i);
    clusters.set(l, list);
  });
  if (clusters.size < 2 || clusters.size > points.length - 1) {
    throw new RangeError('silhouette needs between 2 and n - 1 clusters');
  }
  const dist = (i: number, j: number) => Math.sqrt(sqDist(points[i]!, points[j]!));
  let total = 0;
  points.forEach((_, i) => {
    const own = clusters.get(labels[i]!)!;
    if (own.length === 1) return; // a singleton's silhouette is defined as 0
    const a = own.reduce((s, j) => s + (j === i ? 0 : dist(i, j)), 0) / (own.length - 1);
    let b = Infinity;
    for (const [l, members] of clusters) {
      if (l === labels[i]) continue;
      b = Math.min(b, members.reduce((s, j) => s + dist(i, j), 0) / members.length);
    }
    const m = Math.max(a, b);
    total += m === 0 ? 0 : (b - a) / m;
  });
  return total / points.length;
}

export function elbowCurve(points: Point[], ks: number[], opts: KMeansOptions): ElbowPoint[] {
  return ks.map((k) => ({ k, inertia: kmeans(points, k, opts).inertia }));
}

/** The point farthest from the straight line joining the first and last points (both axes scaled to [0, 1]). */
export function chooseElbow(curve: ElbowPoint[]): number {
  if (curve.length < 3) throw new RangeError('need at least 3 points to find an elbow');
  const ks = curve.map((p) => p.k), is = curve.map((p) => p.inertia);
  const kMin = Math.min(...ks), kMax = Math.max(...ks), iMin = Math.min(...is), iMax = Math.max(...is);
  if (kMax === kMin) throw new RangeError('k values must differ');
  const x = (k: number) => (k - kMin) / (kMax - kMin);
  const y = (v: number) => (iMax === iMin ? 0 : (v - iMin) / (iMax - iMin));
  const [x1, y1] = [x(curve[0]!.k), y(curve[0]!.inertia)];
  const [x2, y2] = [x(curve.at(-1)!.k), y(curve.at(-1)!.inertia)];
  let best = curve[0]!.k, bestD = -1;
  for (const p of curve) {
    const d = Math.abs((x2 - x1) * (y1 - y(p.inertia)) - (x1 - x(p.k)) * (y2 - y1)); // ∝ distance to the chord
    if (d > bestD + 1e-12) { bestD = d; best = p.k; }
  }
  return best;
}
