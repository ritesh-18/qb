// Write your solution here. Keep exported names and signatures.

export type Candidate = { id: string; embedding: number[]; source?: string };
export type MmrOptions = {
  k: number;
  lambda?: number; // default 0.5
  maxPerSource?: number; // L3
};
export type TuneOptions = { k: number; lambdas: number[]; maxRedundancy: number };
export type TuneResult = { lambda: number; ids: string[]; relevance: number; redundancy: number };

// L1
export function cosine(a: number[], b: number[]): number {
  throw new Error('TODO');
}

// L1 (the maxPerSource option is L3)
export function mmr(query: number[], candidates: Candidate[], opts: MmrOptions): string[] {
  throw new Error('TODO');
}

// L2
export function redundancy(embeddings: number[][]): number {
  throw new Error('TODO');
}

export function averageRelevance(query: number[], embeddings: number[][]): number {
  throw new Error('TODO');
}

export function tuneLambda(query: number[], candidates: Candidate[], opts: TuneOptions): TuneResult {
  throw new Error('TODO');
}
