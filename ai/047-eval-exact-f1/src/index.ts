// Write your solution here. Keep exported names and signatures.

export interface Example {
  id: string;
  category: string;
  prediction: string;
  answers: string[];
}

export interface Summary {
  n: number;
  exactMatch: number;
  f1: number;
  exactMatchCI: [number, number];
  f1CI: [number, number];
}

export interface EvalReport {
  overall: Summary;
  byCategory: Record<string, Summary>;
}

export interface EvalOptions {
  rng: () => number;
  resamples?: number;
  confidence?: number;
}

// L1
export function normalizeAnswer(s: string): string {
  throw new Error('TODO');
}

export function exactMatch(prediction: string, gold: string | string[]): 0 | 1 {
  throw new Error('TODO');
}

// L2
export function f1Score(prediction: string, gold: string | string[]): number {
  throw new Error('TODO');
}

// L3
export function evaluate(examples: Example[], opts: EvalOptions): EvalReport {
  throw new Error('TODO');
}
