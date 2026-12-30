// Reference solution for 100 · Graph Valid Tree.

export class UnionFind {
  private readonly parent: Int32Array;
  private readonly size: Int32Array;
  private sets: number;

  constructor(n: number) {
    if (!Number.isInteger(n) || n < 0) throw new RangeError(`bad size: ${n}`);
    this.parent = new Int32Array(n);
    this.size = new Int32Array(n).fill(1);
    for (let i = 0; i < n; i++) this.parent[i] = i;
    this.sets = n;
  }

  private check(x: number): void {
    if (!Number.isInteger(x) || x < 0 || x >= this.parent.length) {
      throw new RangeError(`element ${x} is outside 0..${this.parent.length - 1}`);
    }
  }

  find(x: number): number {
    this.check(x);
    let root = x;
    while (this.parent[root] !== root) root = this.parent[root]!;
    // Path compression: point every node on the way straight at the root.
    while (this.parent[x] !== root) {
      const next = this.parent[x]!;
      this.parent[x] = root;
      x = next;
    }
    return root;
  }

  union(a: number, b: number): boolean {
    let ra = this.find(a);
    let rb = this.find(b);
    if (ra === rb) return false;
    // Union by size: hang the smaller tree under the larger one, so trees stay shallow.
    if (this.size[ra]! < this.size[rb]!) [ra, rb] = [rb, ra];
    this.parent[rb] = ra;
    this.size[ra] = this.size[ra]! + this.size[rb]!;
    this.sets--;
    return true;
  }

  connected(a: number, b: number): boolean {
    return this.find(a) === this.find(b);
  }

  get components(): number {
    return this.sets;
  }

  componentSize(x: number): number {
    return this.size[this.find(x)]!;
  }
}

export function validTree(n: number, edges: [number, number][]): boolean {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`n must be at least 1, got ${n}`);
  const uf = new UnionFind(n);
  for (const [a, b] of edges) {
    for (const x of [a, b]) {
      if (!Number.isInteger(x) || x < 0 || x >= n) throw new RangeError(`node ${x} is outside 0..${n - 1}`);
    }
  }
  // A tree on n nodes has exactly n - 1 edges. With that many edges, "no cycle"
  // and "connected" mean the same thing, so checking for cycles is enough.
  if (edges.length !== n - 1) return false;
  for (const [a, b] of edges) {
    if (!uf.union(a, b)) return false; // already connected: this edge closes a cycle
  }
  return true;
}

export function findRedundantConnection(edges: [number, number][]): [number, number] {
  const n = edges.length;
  if (n === 0) throw new RangeError('edges must not be empty');
  for (const [a, b] of edges) {
    for (const x of [a, b]) {
      if (!Number.isInteger(x) || x < 1 || x > n) throw new RangeError(`node ${x} is outside 1..${n}`);
    }
  }
  const uf = new UnionFind(n + 1); // nodes are 1-based
  // The first edge that joins two already-connected nodes closes the only cycle,
  // and it is the cycle edge that appears last in the input.
  for (const [a, b] of edges) {
    if (!uf.union(a, b)) return [a, b];
  }
  // n nodes and n edges always contain a cycle, so this is unreachable.
  throw new RangeError('no redundant edge found');
}
