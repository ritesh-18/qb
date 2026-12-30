// Write your solution here. Keep exported names and signatures.

// ---------- L1 ----------

export function levenshtein(a: string, b: string): number {
  throw new Error('TODO');
}

// ---------- L2 ----------

export function damerauLevenshtein(a: string, b: string): number {
  throw new Error('TODO');
}

export type SimilarityOptions = { damerau?: boolean; caseInsensitive?: boolean };

export function similarity(a: string, b: string, opts: SimilarityOptions = {}): number {
  throw new Error('TODO');
}

// ---------- L3 ----------

export function boundedLevenshtein(a: string, b: string, maxDistance: number): number | null {
  throw new Error('TODO');
}

export type FuzzyMatch = { candidate: string; index: number; distance: number };

export function fuzzyMatch(
  query: string,
  candidates: string[],
  opts: { maxDistance: number; limit?: number; caseInsensitive?: boolean },
): FuzzyMatch[] {
  throw new Error('TODO');
}
