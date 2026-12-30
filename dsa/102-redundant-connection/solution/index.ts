export type Edge = [number, number];

function validate(edges: Edge[]): number {
  const n = edges.length;
  if (n === 0) throw new RangeError('edges must not be empty');
  for (const [a, b] of edges) {
    for (const x of [a, b]) {
      if (!Number.isInteger(x) || x < 1 || x > n) throw new RangeError(`node ${x} is out of range [1, ${n}]`);
    }
  }
  return n;
}

/** Union-find over 1..n with union by size and iterative path compression. */
class DSU {
  private readonly parent: Int32Array;
  private readonly size: Int32Array;
  constructor(n: number) {
    this.parent = new Int32Array(n + 1);
    this.size = new Int32Array(n + 1).fill(1);
    for (let i = 0; i <= n; i++) this.parent[i] = i;
  }
  find(x: number): number {
    let r = x;
    while (this.parent[r]! !== r) r = this.parent[r]!;
    while (this.parent[x]! !== r) {
      const next = this.parent[x]!;
      this.parent[x] = r;
      x = next;
    }
    return r;
  }
  /** Returns false if a and b were already connected (the edge closes a cycle). */
  union(a: number, b: number): boolean {
    let ra = this.find(a);
    let rb = this.find(b);
    if (ra === rb) return false;
    if (this.size[ra]! < this.size[rb]!) [ra, rb] = [rb, ra];
    this.parent[rb] = ra;
    this.size[ra]! += this.size[rb]!;
    return true;
  }
}

export function findRedundantConnection(edges: Edge[]): Edge {
  const n = validate(edges);
  const dsu = new DSU(n);
  // The first edge that joins two already-connected nodes is the last cycle edge in input order.
  for (const [a, b] of edges) {
    if (!dsu.union(a, b)) return [a, b];
  }
  throw new Error('no redundant edge: input is not a tree plus one edge');
}

export function findRedundantDirectedConnection(edges: Edge[]): Edge {
  const n = validate(edges);
  // Step 1: is there a node with two parents? Remember both incoming edges.
  const parentEdge = new Array<number>(n + 1).fill(-1);
  let first = -1;
  let second = -1;
  edges.forEach(([, child], i) => {
    if (parentEdge[child] === -1) parentEdge[child] = i;
    else { first = parentEdge[child]!; second = i; }
  });

  // Step 2: union every edge except `second`, looking for a cycle.
  const dsu = new DSU(n);
  for (let i = 0; i < n; i++) {
    if (i === second) continue;
    const [u, v] = edges[i]!;
    if (!dsu.union(u, v)) {
      // A cycle remains even without `second`. If a node has two parents, the culprit is the
      // other incoming edge (`first`), which is on the cycle. Otherwise it is this edge.
      return first === -1 ? edges[i]! : edges[first]!;
    }
  }
  // No cycle without `second`, so removing `second` (the later of the two) leaves a valid tree.
  return edges[second]!;
}
