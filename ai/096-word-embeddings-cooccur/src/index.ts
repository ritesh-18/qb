// Write your solution here. Keep exported names and signatures.

export type Matrix = number[][];

/** Seeded PRNG returning floats in [0, 1). Use it to initialise power iteration (L3). */
export function createRng(seed: number): () => number {
  throw new Error('TODO');
}

// L1
export function tokenize(text: string): string[] {
  throw new Error('TODO');
}

// L3
export function cosine(a: number[], b: number[]): number {
  throw new Error('TODO');
}

// L3
export function topSingular(
  matrix: Matrix,
  k: number,
  opts: { iterations?: number; seed?: number } = {},
): { values: number[]; U: number[][]; V: number[][] } {
  throw new Error('TODO');
}

// L3
export function analogy(vectors: Map<string, number[]>, a: string, b: string, c: string, k = 1): string[] {
  throw new Error('TODO');
}

export class CooccurrenceModel {
  readonly vocab: string[] = [];

  // L1
  static fromText(text: string, opts: { window: number; minCount?: number }): CooccurrenceModel {
    throw new Error('TODO');
  }

  indexOf(word: string): number {
    throw new Error('TODO');
  }

  count(a: string, b: string): number {
    throw new Error('TODO');
  }

  matrix(): Matrix {
    throw new Error('TODO');
  }

  // L2
  ppmi(opts: { alpha?: number } = {}): Matrix {
    throw new Error('TODO');
  }

  // L3
  embed(dim: number, opts: { iterations?: number; seed?: number; alpha?: number } = {}): void {
    throw new Error('TODO');
  }

  vector(word: string): number[] {
    throw new Error('TODO');
  }

  vectorsMap(): Map<string, number[]> {
    throw new Error('TODO');
  }

  similarity(a: string, b: string): number {
    throw new Error('TODO');
  }

  mostSimilar(word: string, k: number): Array<{ word: string; score: number }> {
    throw new Error('TODO');
  }
}
