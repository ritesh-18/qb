// Write your solution here. Keep exported names and signatures.

export type Scored = { id: string; score: number };
export type WeightedList = { results: Scored[]; weight: number };
export type Chunk = { docId: string; embedding: number[] };
export type HybridHit = { id: string; docId: string; score: number };

export type FuseAndDiversifyOptions = {
  lists: string[][]; // ranked chunk ids, best first (e.g. BM25 and vector results)
  chunks: Record<string, Chunk>;
  k: number;
  lambda?: number; // default 0.7
  rrfK?: number; // default 60
};

// L1
export function rrf(lists: string[][], k = 60): Scored[] {
  throw new Error('TODO');
}

// L2
export function minMaxNormalize(results: Scored[]): Scored[] {
  throw new Error('TODO');
}

export function weightedFusion(lists: WeightedList[]): Scored[] {
  throw new Error('TODO');
}

// L3
export function cosine(a: number[], b: number[]): number {
  throw new Error('TODO');
}

export function fuseAndDiversify(opts: FuseAndDiversifyOptions): HybridHit[] {
  throw new Error('TODO');
}
