// Write your solution here. Keep exported names and signatures.

// ---------- L1 ----------

export function fnv1a64(s: string): bigint {
  throw new Error('TODO');
}

export function tokenize(text: string): string[] {
  throw new Error('TODO');
}

export function simhash(text: string): bigint {
  throw new Error('TODO');
}

// ---------- L2 ----------

export function hammingDistance(a: bigint, b: bigint): number {
  throw new Error('TODO');
}

export function isNearDuplicate(a: bigint, b: bigint, maxDistance = 3): boolean {
  throw new Error('TODO');
}

// ---------- L3 ----------

export type Match = { id: string; distance: number };

export class SimHashIndex {
  readonly maxDistance: number = 0;
  readonly blocks: number = 0;

  constructor(maxDistance = 3, blocks = maxDistance + 1) {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }

  get lastQueryCandidates(): number {
    throw new Error('TODO');
  }

  add(id: string, hash: bigint): void {
    throw new Error('TODO');
  }

  query(hash: bigint): Match[] {
    throw new Error('TODO');
  }
}
