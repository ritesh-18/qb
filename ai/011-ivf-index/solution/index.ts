export type KMeansOptions = { rng: () => number; maxIter?: number };
export type KMeansResult = { centroids: number[][]; assignments: number[]; iterations: number; inertia: number };
export type Neighbor = { id: string; distance: number };
export type LabeledVector = { id: string; vector: number[] };
export type EvalRow = { nprobe: number; recall: number; avgScanned: number };

export function l2sq(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i]! - b[i]!;
    s += d * d;
  }
  return s;
}

/** Index of the nearest centroid; ties go to the lower index. */
export function nearest(v: number[], centroids: number[][]): number {
  let best = 0;
  let bestD = Infinity;
  centroids.forEach((c, i) => {
    const d = l2sq(v, c);
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

// ---------- L1 ----------

export function kMeans(vectors: number[][], k: number, opts: KMeansOptions): KMeansResult {
  const n = vectors.length;
  if (n === 0) throw new RangeError('need at least one vector');
  if (!Number.isInteger(k) || k < 1 || k > n) throw new RangeError(`k must be an integer in [1, ${n}]`);
  const dim = vectors[0]!.length;
  if (vectors.some((v) => v.length !== dim)) throw new RangeError('all vectors must have the same dimension');
  const maxIter = opts.maxIter ?? 50;

  // Init: k distinct points picked with a partial Fisher-Yates shuffle driven by the injected rng.
  const idx = vectors.map((_, i) => i);
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(opts.rng() * (n - i));
    [idx[i], idx[j]] = [idx[j]!, idx[i]!];
  }
  let centroids = idx.slice(0, k).map((i) => [...vectors[i]!]);
  const assign = () => vectors.map((v) => nearest(v, centroids));
  let assignments = assign();
  let iterations = 0;

  for (let iter = 1; iter <= maxIter; iter++) {
    centroids = update(vectors, assignments, centroids, k, dim);
    const next = assign();
    iterations = iter;
    const changed = next.some((a, i) => a !== assignments[i]);
    assignments = next;
    if (!changed) break;
  }
  const inertia = vectors.reduce((s, v, i) => s + l2sq(v, centroids[assignments[i]!]!), 0);
  return { centroids, assignments, iterations, inertia };
}

/** New centroid = mean of its points. An empty cluster takes the point farthest from its own centroid. */
function update(vectors: number[][], assignments: number[], old: number[][], k: number, dim: number): number[][] {
  const sums = Array.from({ length: k }, () => new Array<number>(dim).fill(0));
  const counts = new Array<number>(k).fill(0);
  vectors.forEach((v, i) => {
    const c = assignments[i]!;
    counts[c]!++;
    for (let d = 0; d < dim; d++) sums[c]![d]! += v[d]!;
  });
  const next = sums.map((s, c) => (counts[c] ? s.map((x) => x / counts[c]!) : [...old[c]!]));
  const used = new Set<number>();
  for (let c = 0; c < k; c++) {
    if (counts[c]) continue;
    let far = -1;
    let farD = -1;
    vectors.forEach((v, i) => {
      if (used.has(i)) return;
      const d = l2sq(v, next[assignments[i]!]!);
      if (d > farD) { farD = d; far = i; }
    });
    if (far >= 0) { used.add(far); next[c] = [...vectors[far]!]; }
  }
  return next;
}

// ---------- L2 ----------

type Entry = { id: string; vector: number[]; seq: number };

export class IVFIndex {
  readonly nlist: number;
  private readonly rng: () => number;
  private readonly maxIter: number;
  private centroids: number[][] = [];
  private lists: Entry[][] = [];
  private ids = new Set<string>();
  private dim = -1;
  private seq = 0;
  private scanned = 0;
  // drift tracking
  private baseline = 0;
  private addedSum = 0;
  private addedCount = 0;

  constructor(opts: { nlist: number; rng: () => number; maxIter?: number }) {
    if (!Number.isInteger(opts.nlist) || opts.nlist < 1) throw new RangeError('nlist must be a positive integer');
    this.nlist = opts.nlist;
    this.rng = opts.rng;
    this.maxIter = opts.maxIter ?? 50;
  }

  get trained(): boolean {
    return this.centroids.length > 0;
  }

  get size(): number {
    return this.ids.size;
  }

  train(vectors: number[][]): void {
    if (vectors.length < this.nlist) throw new RangeError(`need at least ${this.nlist} training vectors`);
    const res = kMeans(vectors, this.nlist, { rng: this.rng, maxIter: this.maxIter });
    this.centroids = res.centroids;
    this.dim = res.centroids[0]!.length;
    this.baseline = res.inertia / vectors.length; // mean squared distance to the nearest centroid
    this.addedSum = 0;
    this.addedCount = 0;
    // Re-file anything already stored under the new centroids.
    const all = this.lists.flat().sort((a, b) => a.seq - b.seq);
    this.lists = this.centroids.map(() => []);
    for (const e of all) this.lists[nearest(e.vector, this.centroids)]!.push(e);
  }

  add(id: string, vector: number[]): void {
    if (!this.trained) throw new Error('index must be trained before add');
    if (this.ids.has(id)) throw new Error(`id already exists: ${id}`);
    if (vector.length !== this.dim) throw new RangeError(`expected dim ${this.dim}, got ${vector.length}`);
    const c = nearest(vector, this.centroids);
    this.lists[c]!.push({ id, vector: [...vector], seq: this.seq++ });
    this.ids.add(id);
    this.addedSum += l2sq(vector, this.centroids[c]!);
    this.addedCount++;
  }

  search(query: number[], k: number, nprobe = 1): Neighbor[] {
    if (!this.trained) throw new Error('index must be trained before search');
    if (query.length !== this.dim) throw new RangeError(`expected dim ${this.dim}, got ${query.length}`);
    if (!Number.isInteger(nprobe) || nprobe < 1) throw new RangeError('nprobe must be a positive integer');
    if (k <= 0) return [];
    const probe = this.centroids
      .map((c, i) => ({ i, d: l2sq(query, c) }))
      .sort((a, b) => a.d - b.d || a.i - b.i)
      .slice(0, nprobe);
    const hits: Array<{ id: string; distance: number; seq: number }> = [];
    for (const { i } of probe) {
      for (const e of this.lists[i]!) {
        this.scanned++;
        hits.push({ id: e.id, distance: l2sq(query, e.vector), seq: e.seq });
      }
    }
    hits.sort((a, b) => a.distance - b.distance || a.seq - b.seq);
    return hits.slice(0, k).map(({ id, distance }) => ({ id, distance }));
  }

  listSizes(): number[] {
    return this.lists.map((l) => l.length);
  }

  stats() { return { scanned: this.scanned }; }
  resetStats() { this.scanned = 0; }

  // ---------- L3 ----------

  /** Mean distance of vectors added since training, relative to the training baseline. 1 means "no drift". */
  driftRatio(): number {
    if (this.addedCount === 0) return 1;
    const mean = this.addedSum / this.addedCount;
    if (this.baseline === 0) return mean === 0 ? 1 : Infinity;
    return mean / this.baseline;
  }

  needsRebuild(threshold = 1.5): boolean {
    return this.driftRatio() > threshold;
  }

  /** Retrain on everything stored, re-file every vector, and reset the drift counters. */
  rebuild(): void {
    const all = this.lists.flat().sort((a, b) => a.seq - b.seq);
    this.train(all.map((e) => e.vector));
  }
}

export function bruteForce(data: LabeledVector[], query: number[], k: number): Neighbor[] {
  return data
    .map((d, i) => ({ id: d.id, distance: l2sq(query, d.vector), i }))
    .sort((a, b) => a.distance - b.distance || a.i - b.i)
    .slice(0, Math.max(0, k))
    .map(({ id, distance }) => ({ id, distance }));
}

export function evaluate(
  index: IVFIndex, data: LabeledVector[], queries: number[][], k: number, nprobeValues: number[],
): EvalRow[] {
  const truth = queries.map((q) => bruteForce(data, q, k).map((n) => n.id));
  return [...nprobeValues].sort((a, b) => a - b).map((nprobe) => {
    index.resetStats();
    let sum = 0;
    queries.forEach((q, qi) => {
      const got = new Set(index.search(q, k, nprobe).map((n) => n.id));
      const t = truth[qi]!;
      sum += t.length === 0 ? 1 : t.filter((id) => got.has(id)).length / t.length;
    });
    const n = queries.length;
    return { nprobe, recall: n ? sum / n : 1, avgScanned: n ? index.stats().scanned / n : 0 };
  });
}
