// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Edge = [number, number];

/** L1 (and L2: must handle n = 200,000 without recursion). */
export function countComponents(n: number, edges: Edge[]): number {
  throw new Error('TODO');
}

// L2
export class UnionFind {
  constructor(n: number) {
    throw new Error('TODO');
  }

  find(x: number): number {
    throw new Error('TODO');
  }

  union(a: number, b: number): boolean {
    throw new Error('TODO');
  }

  connected(a: number, b: number): boolean {
    throw new Error('TODO');
  }

  get count(): number {
    throw new Error('TODO');
  }
}

// L3
export function componentsAfterEach(n: number, edges: Edge[]): number[] {
  throw new Error('TODO');
}
