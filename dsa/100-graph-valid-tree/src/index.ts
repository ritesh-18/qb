// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// L1: do these undirected edges on nodes 0..n-1 form exactly one tree?
// Throws RangeError if n < 1 or an edge uses a node outside 0..n-1.
export function validTree(n: number, edges: [number, number][]): boolean {
  throw new Error('TODO');
}

// L2: a disjoint-set (union-find) structure with near-O(1) operations.
// Every method throws RangeError for an element outside 0..n-1.
export class UnionFind {
  constructor(n: number) {
    throw new Error('TODO');
  }

  /** The representative (root) of x's set. */
  find(x: number): number {
    throw new Error('TODO');
  }

  /** Merge the sets of a and b. Returns false if they were already in the same set. */
  union(a: number, b: number): boolean {
    throw new Error('TODO');
  }

  connected(a: number, b: number): boolean {
    throw new Error('TODO');
  }

  /** Number of separate sets. */
  get components(): number {
    throw new Error('TODO');
  }

  /** Number of elements in x's set. */
  componentSize(x: number): number {
    throw new Error('TODO');
  }
}

// L3: nodes are 1..n and edges.length === n: a tree plus one extra edge.
// Return the edge to remove so a tree remains; if several work, the one that appears last.
export function findRedundantConnection(edges: [number, number][]): [number, number] {
  throw new Error('TODO');
}
