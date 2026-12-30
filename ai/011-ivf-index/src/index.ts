// Write your solution here. Keep exported names and signatures.

export type KMeansOptions = { rng: () => number; maxIter?: number };
export type KMeansResult = { centroids: number[][]; assignments: number[]; iterations: number; inertia: number };
export type Neighbor = { id: string; distance: number };
export type LabeledVector = { id: string; vector: number[] };
export type EvalRow = { nprobe: number; recall: number; avgScanned: number };

// L1
export function l2sq(a: ArrayLike<number>, b: ArrayLike<number>): number {
  throw new Error('TODO');
}

export function nearest(v: number[], centroids: number[][]): number {
  throw new Error('TODO');
}

export function kMeans(vectors: number[][], k: number, opts: KMeansOptions): KMeansResult {
  throw new Error('TODO');
}

// L2
export class IVFIndex {
  readonly nlist: number;

  constructor(opts: { nlist: number; rng: () => number; maxIter?: number }) {
    throw new Error('TODO');
  }

  get trained(): boolean {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }

  train(vectors: number[][]): void {
    throw new Error('TODO');
  }

  add(id: string, vector: number[]): void {
    throw new Error('TODO');
  }

  search(query: number[], k: number, nprobe = 1): Neighbor[] {
    throw new Error('TODO');
  }

  listSizes(): number[] {
    throw new Error('TODO');
  }

  stats(): { scanned: number } {
    throw new Error('TODO');
  }

  resetStats(): void {
    throw new Error('TODO');
  }

  // L3
  driftRatio(): number {
    throw new Error('TODO');
  }

  needsRebuild(threshold = 1.5): boolean {
    throw new Error('TODO');
  }

  rebuild(): void {
    throw new Error('TODO');
  }
}

// L3
export function bruteForce(data: LabeledVector[], query: number[], k: number): Neighbor[] {
  throw new Error('TODO');
}

export function evaluate(
  index: IVFIndex, data: LabeledVector[], queries: number[][], k: number, nprobeValues: number[],
): EvalRow[] {
  throw new Error('TODO');
}
