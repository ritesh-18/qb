// Write your solution here. Keep exported names and signatures.

// ---------- L1 ----------

export function shingles(text: string, k = 3): Set<string> {
  throw new Error('TODO');
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  throw new Error('TODO');
}

// ---------- L2 ----------

/** Value of every slot in the signature of an empty set. */
export const EMPTY_SLOT = 0xffffffff;

export class MinHasher {
  constructor(readonly numHashes: number, readonly seed = 1) {
    throw new Error('TODO');
  }

  signature(set: Set<string>): number[] {
    throw new Error('TODO');
  }

  static estimate(a: number[], b: number[]): number {
    throw new Error('TODO');
  }
}

// ---------- L3 ----------

export class LSHIndex {
  readonly bands: number = 0;
  readonly rows: number = 0;

  constructor(opts: { bands: number; rows: number }) {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }

  add(id: string, signature: number[]): void {
    throw new Error('TODO');
  }

  candidates(signature: number[], excludeId?: string): string[] {
    throw new Error('TODO');
  }

  static threshold(bands: number, rows: number): number {
    throw new Error('TODO');
  }

  static probability(s: number, bands: number, rows: number): number {
    throw new Error('TODO');
  }

  static chooseBandsRows(numHashes: number, target: number): { bands: number; rows: number } {
    throw new Error('TODO');
  }
}

export function findNearDuplicates(
  docs: Record<string, string>,
  opts: { numHashes: number; bands: number; rows: number; minSimilarity: number; k?: number; seed?: number },
): Array<[string, string, number]> {
  throw new Error('TODO');
}
