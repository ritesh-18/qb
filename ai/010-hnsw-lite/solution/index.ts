export type Neighbor = { id: string; distance: number };
export type LabeledVector = { id: string; vector: number[] };
export type SweepRow = { ef: number; recall: number; avgDistanceComputations: number };

/** Squared Euclidean distance. Same ranking as Euclidean, without the square root. */
export function l2sq(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i]! - b[i]!;
    s += d * d;
  }
  return s;
}

/** Binary heap; `before(a, b)` is true when a should come out first. */
class Heap<T> {
  private items: T[] = [];
  constructor(private readonly before: (a: T, b: T) => boolean) {}
  get size() { return this.items.length; }
  peek(): T | undefined { return this.items[0]; }
  push(x: T) {
    const h = this.items;
    h.push(x);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.before(h[i]!, h[p]!)) break;
      [h[i], h[p]] = [h[p]!, h[i]!];
      i = p;
    }
  }
  pop(): T | undefined {
    const h = this.items;
    const top = h[0];
    const last = h.pop();
    if (h.length > 0 && last !== undefined) {
      h[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < h.length && this.before(h[l]!, h[m]!)) m = l;
        if (r < h.length && this.before(h[r]!, h[m]!)) m = r;
        if (m === i) break;
        [h[i], h[m]] = [h[m]!, h[i]!];
        i = m;
      }
    }
    return top;
  }
  toArray(): T[] { return [...this.items]; }
}

type Cand = { node: number; dist: number };
// Closer first; equal distance → earlier node first, so results are deterministic.
const closer = (a: Cand, b: Cand) => a.dist < b.dist || (a.dist === b.dist && a.node < b.node);
const farther = (a: Cand, b: Cand) => closer(b, a);

/** Shared graph storage and the beam search used by both NSW and HNSW. */
abstract class GraphIndex {
  protected ids: string[] = [];
  protected vectors: number[][] = [];
  protected links: number[][][] = []; // links[node][level] = neighbour nodes
  protected byId = new Map<string, number>();
  protected dim = -1;
  protected entry = -1;
  private distanceCalls = 0;

  constructor(readonly M: number, readonly efConstruction: number) {
    if (!Number.isInteger(M) || M < 2) throw new RangeError('M must be an integer >= 2');
    if (!Number.isInteger(efConstruction) || efConstruction < 1) throw new RangeError('efConstruction must be >= 1');
  }

  get size(): number { return this.ids.length; }

  stats() { return { distanceComputations: this.distanceCalls }; }
  resetStats() { this.distanceCalls = 0; }

  protected dist(q: number[], node: number): number {
    this.distanceCalls++;
    return l2sq(q, this.vectors[node]!);
  }

  protected check(v: number[]) {
    if (this.dim !== -1 && v.length !== this.dim) throw new RangeError(`expected dim ${this.dim}, got ${v.length}`);
  }

  protected createNode(id: string, v: number[], level: number): number {
    if (this.byId.has(id)) throw new Error(`id already exists: ${id}`);
    if (this.dim === -1) {
      if (v.length === 0) throw new RangeError('vector must not be empty');
      this.dim = v.length;
    }
    this.check(v);
    const node = this.ids.length;
    this.ids.push(id);
    this.vectors.push([...v]);
    this.links.push(Array.from({ length: level + 1 }, () => []));
    this.byId.set(id, node);
    return node;
  }

  /** Beam search on one layer: returns up to `ef` closest nodes found, closest first. */
  protected searchLayer(q: number[], entries: number[], ef: number, level: number): Cand[] {
    const visited = new Set<number>(entries);
    const candidates = new Heap<Cand>(closer); // to explore, closest first
    const results = new Heap<Cand>(farther); // best found, worst on top
    for (const e of entries) {
      const c = { node: e, dist: this.dist(q, e) };
      candidates.push(c);
      results.push(c);
      if (results.size > ef) results.pop();
    }
    while (candidates.size > 0) {
      const c = candidates.pop()!;
      // Every remaining candidate is farther than our worst result: stop.
      if (results.size >= ef && c.dist > results.peek()!.dist) break;
      for (const n of this.links[c.node]![level] ?? []) {
        if (visited.has(n)) continue;
        visited.add(n);
        const d = this.dist(q, n);
        if (results.size < ef || d < results.peek()!.dist) {
          const nc = { node: n, dist: d };
          candidates.push(nc);
          results.push(nc);
          if (results.size > ef) results.pop();
        }
      }
    }
    return results.toArray().sort((a, b) => (closer(a, b) ? -1 : 1));
  }

  /** Link `node` to its nearest `M` found candidates on `level`, both ways, pruning overfull lists. */
  protected connect(node: number, found: Cand[], level: number, maxDegree: number) {
    const chosen = found.filter((c) => c.node !== node).slice(0, this.M);
    this.links[node]![level] = chosen.map((c) => c.node);
    for (const c of chosen) {
      const list = this.links[c.node]![level]!;
      list.push(node);
      if (list.length > maxDegree) {
        // Keep the neighbour's closest links (no distance counting: this is build-time bookkeeping).
        const base = this.vectors[c.node]!;
        list.sort((a, b) => l2sq(base, this.vectors[a]!) - l2sq(base, this.vectors[b]!) || a - b);
        list.length = maxDegree;
      }
    }
  }

  neighbors(id: string, level = 0): string[] {
    const node = this.byId.get(id);
    if (node === undefined) throw new Error(`unknown id: ${id}`);
    return (this.links[node]![level] ?? []).map((n) => this.ids[n]!);
  }

  protected toNeighbors(cands: Cand[], k: number): Neighbor[] {
    return cands.slice(0, k).map((c) => ({ id: this.ids[c.node]!, distance: c.dist }));
  }
}

// ---------- L1 ----------

export class NSW extends GraphIndex {
  constructor(opts: { M?: number; efConstruction?: number } = {}) {
    super(opts.M ?? 8, opts.efConstruction ?? 32);
  }

  add(id: string, vector: number[]): void {
    const node = this.createNode(id, vector, 0);
    if (this.entry === -1) { this.entry = node; return; }
    const found = this.searchLayer(vector, [this.entry], this.efConstruction, 0);
    this.connect(node, found, 0, 2 * this.M);
  }

  /** Pure greedy walk: move to the closest neighbour until none is closer. Can stop at a local minimum. */
  greedySearch(query: number[]): Neighbor | undefined {
    if (this.entry === -1) return undefined;
    this.check(query);
    let cur = { node: this.entry, dist: this.dist(query, this.entry) };
    for (;;) {
      let next = cur;
      for (const n of this.links[cur.node]![0]!) {
        const d = this.dist(query, n);
        if (d < next.dist) next = { node: n, dist: d };
      }
      if (next === cur) return { id: this.ids[cur.node]!, distance: cur.dist };
      cur = next;
    }
  }

  search(query: number[], k: number, ef = Math.max(k, 16)): Neighbor[] {
    if (this.entry === -1 || k <= 0) return [];
    this.check(query);
    return this.toNeighbors(this.searchLayer(query, [this.entry], Math.max(ef, k), 0), k);
  }
}

// ---------- L2 ----------

export class HNSW extends GraphIndex {
  private readonly rng: () => number;
  private readonly mL: number;
  private top = -1; // highest level in the graph

  constructor(opts: { M?: number; efConstruction?: number; rng: () => number }) {
    super(opts.M ?? 8, opts.efConstruction ?? 64);
    this.rng = opts.rng;
    this.mL = 1 / Math.log(this.M);
  }

  get maxLevel(): number { return this.top; }

  levelOf(id: string): number {
    const node = this.byId.get(id);
    if (node === undefined) throw new Error(`unknown id: ${id}`);
    return this.links[node]!.length - 1;
  }

  private randomLevel(): number {
    // Exponential decay: about 1/M of nodes reach level 1, 1/M² level 2, ...
    // log(1 / (1 - r)) rather than -log(1 - r): the latter gives -0 when r = 0.
    return Math.min(16, Math.floor(Math.log(1 / (1 - this.rng())) * this.mL));
  }

  add(id: string, vector: number[]): void {
    if (this.byId.has(id)) throw new Error(`id already exists: ${id}`);
    this.check(vector);
    const level = this.randomLevel();
    const node = this.createNode(id, vector, level);
    if (this.entry === -1) { this.entry = node; this.top = level; return; }

    let ep = [this.entry];
    // Upper layers we only pass through: greedy (ef = 1) to get closer.
    for (let lc = this.top; lc > level; lc--) ep = [this.searchLayer(vector, ep, 1, lc)[0]!.node];
    for (let lc = Math.min(level, this.top); lc >= 0; lc--) {
      const found = this.searchLayer(vector, ep, this.efConstruction, lc);
      this.connect(node, found, lc, lc === 0 ? 2 * this.M : this.M);
      ep = found.map((c) => c.node);
    }
    if (level > this.top) { this.entry = node; this.top = level; }
  }

  search(query: number[], k: number, efSearch = Math.max(k, 16)): Neighbor[] {
    if (this.entry === -1 || k <= 0) return [];
    this.check(query);
    let ep = this.entry;
    for (let lc = this.top; lc > 0; lc--) ep = this.searchLayer(query, [ep], 1, lc)[0]!.node;
    return this.toNeighbors(this.searchLayer(query, [ep], Math.max(efSearch, k), 0), k);
  }
}

// ---------- L3 ----------

export function bruteForce(data: LabeledVector[], query: number[], k: number): Neighbor[] {
  return data
    .map((d, i) => ({ id: d.id, distance: l2sq(query, d.vector), i }))
    .sort((a, b) => a.distance - b.distance || a.i - b.i)
    .slice(0, Math.max(0, k))
    .map(({ id, distance }) => ({ id, distance }));
}

type Searchable = { search(q: number[], k: number, ef?: number): Neighbor[] };

export function recallAt(index: Searchable, data: LabeledVector[], queries: number[][], k: number, ef: number): number {
  if (queries.length === 0) return 1;
  let sum = 0;
  for (const q of queries) {
    const truth = bruteForce(data, q, k).map((n) => n.id);
    const got = new Set(index.search(q, k, ef).map((n) => n.id));
    sum += truth.length === 0 ? 1 : truth.filter((id) => got.has(id)).length / truth.length;
  }
  return sum / queries.length;
}

export function sweepEf(index: HNSW, data: LabeledVector[], queries: number[][], k: number, efValues: number[]): SweepRow[] {
  return [...efValues].sort((a, b) => a - b).map((ef) => {
    const recall = recallAt(index, data, queries, k, ef); // brute force doesn't touch the index counter
    index.resetStats();
    for (const q of queries) index.search(q, k, ef);
    const avg = queries.length ? index.stats().distanceComputations / queries.length : 0;
    return { ef, recall, avgDistanceComputations: avg };
  });
}

/** Smallest ef that reaches the target recall, or null if none does. */
export function tuneEf(
  index: HNSW, data: LabeledVector[], queries: number[][], k: number, targetRecall: number, efValues: number[],
): SweepRow | null {
  return sweepEf(index, data, queries, k, efValues).find((r) => r.recall >= targetRecall) ?? null;
}
