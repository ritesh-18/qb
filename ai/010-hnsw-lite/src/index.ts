// Write your solution here. Keep exported names and signatures.

export type Neighbor = { id: string; distance: number };
export type LabeledVector = { id: string; vector: number[] };
export type SweepRow = { ef: number; recall: number; avgDistanceComputations: number };

// L1
export function l2sq(a: ArrayLike<number>, b: ArrayLike<number>): number {
  throw new Error('TODO');
}

export class NSW {
  constructor(opts: { M?: number; efConstruction?: number } = {}) {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }

  add(id: string, vector: number[]): void {
    throw new Error('TODO');
  }

  greedySearch(query: number[]): Neighbor | undefined {
    throw new Error('TODO');
  }

  search(query: number[], k: number, ef = Math.max(k, 16)): Neighbor[] {
    throw new Error('TODO');
  }

  neighbors(id: string, level = 0): string[] {
    throw new Error('TODO');
  }

  stats(): { distanceComputations: number } {
    throw new Error('TODO');
  }

  resetStats(): void {
    throw new Error('TODO');
  }
}

// L2
export class HNSW {
  constructor(opts: { M?: number; efConstruction?: number; rng: () => number }) {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }

  get maxLevel(): number {
    throw new Error('TODO');
  }

  levelOf(id: string): number {
    throw new Error('TODO');
  }

  add(id: string, vector: number[]): void {
    throw new Error('TODO');
  }

  search(query: number[], k: number, efSearch = Math.max(k, 16)): Neighbor[] {
    throw new Error('TODO');
  }

  neighbors(id: string, level = 0): string[] {
    throw new Error('TODO');
  }

  stats(): { distanceComputations: number } {
    throw new Error('TODO');
  }

  resetStats(): void {
    throw new Error('TODO');
  }
}

// L3
export function bruteForce(data: LabeledVector[], query: number[], k: number): Neighbor[] {
  throw new Error('TODO');
}

export function recallAt(
  index: { search(q: number[], k: number, ef?: number): Neighbor[] },
  data: LabeledVector[],
  queries: number[][],
  k: number,
  ef: number,
): number {
  throw new Error('TODO');
}

export function sweepEf(index: HNSW, data: LabeledVector[], queries: number[][], k: number, efValues: number[]): SweepRow[] {
  throw new Error('TODO');
}

export function tuneEf(
  index: HNSW, data: LabeledVector[], queries: number[][], k: number, targetRecall: number, efValues: number[],
): SweepRow | null {
  throw new Error('TODO');
}
