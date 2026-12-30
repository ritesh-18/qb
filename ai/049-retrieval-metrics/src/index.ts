// Write your solution here. Keep exported names and signatures.

/** Graded relevance: doc id → grade (0 = not relevant). A plain list means grade 1 for each id. */
export type Relevance = Record<string, number> | string[];

export interface QueryCase {
  id: string;
  query: string;
  relevant: Record<string, number>;
}

export type Retriever = (query: string) => Promise<string[]>;

export type Metric = 'recall' | 'precision' | 'rr' | 'ndcg';

export interface QueryScore {
  id: string;
  recall: number;
  precision: number;
  rr: number;
  ndcg: number;
}

export interface EvalResult {
  k: number;
  perQuery: QueryScore[];
  mean: Record<Metric, number>;
  skipped: string[];
}

export interface QueryDiff {
  id: string;
  a: number;
  b: number;
  delta: number;
}

export interface Comparison {
  metric: Metric;
  wins: string[];
  losses: string[];
  ties: string[];
  meanDelta: number;
  diffs: QueryDiff[];
}

// L1
export function recallAtK(retrieved: string[], relevant: Relevance, k: number): number {
  throw new Error('TODO');
}

export function precisionAtK(retrieved: string[], relevant: Relevance, k: number): number {
  throw new Error('TODO');
}

// L2
export function reciprocalRank(retrieved: string[], relevant: Relevance, k = Infinity): number {
  throw new Error('TODO');
}

export function ndcgAtK(retrieved: string[], relevant: Relevance, k: number): number {
  throw new Error('TODO');
}

// L3
export async function evaluateRetriever(dataset: QueryCase[], retrieve: Retriever, k: number): Promise<EvalResult> {
  throw new Error('TODO');
}

export function compareSystems(a: EvalResult, b: EvalResult, metric: Metric, epsilon = 1e-9): Comparison {
  throw new Error('TODO');
}
