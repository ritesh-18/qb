export type Edge = [number, number];

function checkN(n: number): void {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`n must be a non-negative integer, got ${n}`);
}

/**
 * Disjoint-set union with union by size and path compression.
 * Both tricks together make every operation effectively O(1) (inverse Ackermann).
 */
export class UnionFind {
  private readonly parent: Int32Array;
  private readonly size: Int32Array;
  private components: number;

  constructor(n: number) {
    checkN(n);
    this.parent = new Int32Array(n);
    this.size = new Int32Array(n).fill(1);
    for (let i = 0; i < n; i++) this.parent[i] = i;
    this.components = n;
  }

  private check(x: number): void {
    if (!Number.isInteger(x) || x < 0 || x >= this.parent.length) {
      throw new RangeError(`node ${x} is out of range [0, ${this.parent.length})`);
    }
  }

  find(x: number): number {
    this.check(x);
    let root = x;
    while (this.parent[root]! !== root) root = this.parent[root]!;
    // Second pass: point every node on the path straight at the root (iterative, no recursion).
    while (this.parent[x]! !== root) {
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
    if (this.size[ra]! < this.size[rb]!) [ra, rb] = [rb, ra];
    this.parent[rb] = ra; // attach the smaller tree under the larger
    this.size[ra]! += this.size[rb]!;
    this.components--;
    return true;
  }

  connected(a: number, b: number): boolean {
    return this.find(a) === this.find(b);
  }

  get count(): number {
    return this.components;
  }
}

export function countComponents(n: number, edges: Edge[]): number {
  const uf = new UnionFind(n);
  for (const [a, b] of edges) uf.union(a, b);
  return uf.count;
}

export function componentsAfterEach(n: number, edges: Edge[]): number[] {
  const uf = new UnionFind(n);
  return edges.map(([a, b]) => {
    uf.union(a, b);
    return uf.count;
  });
}
