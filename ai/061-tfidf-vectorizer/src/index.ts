// Write your solution here. Keep exported names and signatures.

export interface SparseVector {
  /** Vocabulary indices, strictly increasing. */
  indices: number[];
  values: number[];
}

export interface TfidfOptions {
  /** L2: 'l2' (default) scales each vector to length 1; 'none' leaves raw tf-idf. */
  norm?: 'l2' | 'none';
  /** L2: use 1 + ln(tf) instead of tf. Default false. */
  sublinearTf?: boolean;
  /** L3: smallest and largest n-gram size. Default [1, 1]. */
  ngramRange?: [number, number];
  /** L3: keep terms that appear in at least this many documents. Default 1. */
  minDf?: number;
  /** L3: keep terms that appear in at most this FRACTION of documents, in (0, 1]. Default 1. */
  maxDf?: number;
  /** L3: keep only the most frequent terms across the corpus. Default: no limit. */
  maxFeatures?: number;
}

// L1
export function tokenize(text: string): string[] {
  throw new Error('TODO');
}

// L1
export function termFrequencies(text: string): Map<string, number> {
  throw new Error('TODO');
}

export class TfidfVectorizer {
  constructor(opts: TfidfOptions = {}) {
    throw new Error('TODO');
  }

  // L1
  fit(docs: string[]): this {
    throw new Error('TODO');
  }

  get vocabulary(): string[] {
    throw new Error('TODO');
  }

  indexOf(term: string): number {
    throw new Error('TODO');
  }

  transformCounts(doc: string): SparseVector {
    throw new Error('TODO');
  }

  // L2
  idf(term: string): number {
    throw new Error('TODO');
  }

  transform(doc: string): SparseVector {
    throw new Error('TODO');
  }

  fitTransform(docs: string[]): SparseVector[] {
    throw new Error('TODO');
  }
}

// L2
export function cosineSimilarity(a: SparseVector, b: SparseVector): number {
  throw new Error('TODO');
}
