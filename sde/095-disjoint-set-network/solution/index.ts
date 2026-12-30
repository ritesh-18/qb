/**
 * Union-Find (disjoint set union) with path compression and union by size.
 * Nodes are the integers 0..n-1.
 */
export class UnionFind {
  private readonly parent: number[];
  private readonly sz: number[];
  private components: number;

  constructor(n: number) {
    if (!Number.isInteger(n) || n < 0) throw new RangeError('n must be an integer >= 0');
    this.parent = Array.from({ length: n }, (_, i) => i);
    this.sz = new Array<number>(n).fill(1);
    this.components = n;
  }

  find(x: number): number {
    this.check(x);
    // Iterative so a long chain can't overflow the call stack.
    let root = x;
    while (this.parent[root] !== root) root = this.parent[root]!;
    // Path compression: point every node on the path straight at the root.
    let cur = x;
    while (cur !== root) {
      const next = this.parent[cur]!;
      this.parent[cur] = root;
      cur = next;
    }
    return root;
  }

  union(a: number, b: number): boolean {
    let ra = this.find(a);
    let rb = this.find(b);
    if (ra === rb) return false;
    // Union by size: hang the smaller tree under the bigger one.
    if (this.sz[ra]! < this.sz[rb]!) [ra, rb] = [rb, ra];
    this.parent[rb] = ra;
    this.sz[ra]! += this.sz[rb]!;
    this.components--;
    return true;
  }

  connected(a: number, b: number): boolean {
    return this.find(a) === this.find(b);
  }

  // ---- L2 ----

  get count(): number {
    return this.components;
  }

  sizeOf(x: number): number {
    return this.sz[this.find(x)]!;
  }

  largest(): number {
    let best = 0;
    for (let i = 0; i < this.parent.length; i++) {
      if (this.parent[i] === i && this.sz[i]! > best) best = this.sz[i]!;
    }
    return best;
  }

  private check(x: number): void {
    if (!Number.isInteger(x) || x < 0 || x >= this.parent.length) {
      throw new RangeError(`node ${x} is out of range`);
    }
  }
}

// ---- L3 ----

export type OfflineOp =
  | { kind: 'cut'; a: number; b: number }
  | { kind: 'connected'; a: number; b: number }
  | { kind: 'count' };

const edgeKey = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

/**
 * Union-Find can't delete edges, so we run time backwards:
 * start from the final graph (all cuts applied) and turn each cut into a union.
 */
export function processOffline(
  n: number,
  edges: ReadonlyArray<readonly [number, number]>,
  ops: readonly OfflineOp[],
): Array<boolean | number> {
  const remaining = new Map<string, number>();
  for (const [a, b] of edges) {
    const k = edgeKey(a, b);
    remaining.set(k, (remaining.get(k) ?? 0) + 1);
  }

  // Forward pass: validate cuts and find the final graph.
  for (const op of ops) {
    if (op.kind !== 'cut') continue;
    const k = edgeKey(op.a, op.b);
    const c = remaining.get(k) ?? 0;
    if (c === 0) throw new Error(`cannot cut edge ${op.a}-${op.b}: no such edge`);
    remaining.set(k, c - 1);
  }

  const uf = new UnionFind(n);
  for (const [a, b] of edges) {
    const k = edgeKey(a, b);
    const c = remaining.get(k) ?? 0;
    if (c > 0) {
      uf.union(a, b);
      remaining.set(k, c - 1); // each surviving copy used once
    }
  }

  // Backward pass: answer queries, then "un-cut" each edge.
  const answers: Array<boolean | number> = [];
  for (let i = ops.length - 1; i >= 0; i--) {
    const op = ops[i]!;
    if (op.kind === 'cut') uf.union(op.a, op.b);
    else if (op.kind === 'connected') answers.push(uf.connected(op.a, op.b));
    else answers.push(uf.count);
  }
  return answers.reverse();
}
