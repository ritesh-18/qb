// Write your solution here. Keep exported names and signatures.

export interface NaiveBayesOptions {
  /** Laplace / additive smoothing. Must be > 0. Default 1. */
  alpha?: number;
}

export interface Feature {
  word: string;
  score: number;
}

export interface Contribution {
  word: string;
  count: number;
  contribution: number;
}

export interface Explanation {
  predicted: string;
  runnerUp: string;
  contributions: Contribution[];
}

// L1
export function tokenize(text: string): string[] {
  throw new Error('TODO');
}

export class NaiveBayes {
  constructor(opts: NaiveBayesOptions = {}) {
    throw new Error('TODO');
  }

  // L1
  fit(docs: string[], labels: string[]): this {
    throw new Error('TODO');
  }

  get classes(): string[] {
    throw new Error('TODO');
  }

  get vocabularySize(): number {
    throw new Error('TODO');
  }

  prior(cls: string): number {
    throw new Error('TODO');
  }

  wordProb(word: string, cls: string): number {
    throw new Error('TODO');
  }

  predict(text: string): string {
    throw new Error('TODO');
  }

  // L2
  predictLogProba(text: string): Record<string, number> {
    throw new Error('TODO');
  }

  predictProba(text: string): Record<string, number> {
    throw new Error('TODO');
  }

  // L3
  topFeatures(cls: string, k: number): Feature[] {
    throw new Error('TODO');
  }

  explain(text: string, k = 5): Explanation {
    throw new Error('TODO');
  }
}
