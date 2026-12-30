// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export class UnionFind {
  constructor(n: number) {
    throw new Error('TODO: implement UnionFind');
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

  // L2
  get count(): number {
    throw new Error('TODO');
  }

  sizeOf(x: number): number {
    throw new Error('TODO');
  }

  largest(): number {
    throw new Error('TODO');
  }
}

// L3
export type OfflineOp =
  | { kind: 'cut'; a: number; b: number }
  | { kind: 'connected'; a: number; b: number }
  | { kind: 'count' };

export function processOffline(
  n: number,
  edges: ReadonlyArray<readonly [number, number]>,
  ops: readonly OfflineOp[],
): Array<boolean | number> {
  throw new Error('TODO');
}
