// Write your solution here. Keep exported names and signatures.

export interface RougeScore {
  precision: number;
  recall: number;
  f1: number;
}

export type Smoothing = 'none' | 'add1';

export interface BleuOptions {
  maxN?: number;
  /** L3 */
  smoothing?: Smoothing;
}

export interface CorpusPair {
  candidate: string;
  references: string[];
}

// L1
export function tokenize(s: string): string[] {
  throw new Error('TODO');
}

export function lcsLength(a: string[], b: string[]): number {
  throw new Error('TODO');
}

export function rougeL(candidate: string, reference: string): RougeScore {
  throw new Error('TODO');
}

// L2
export function bleu(candidate: string, references: string[], opts: BleuOptions = {}): number {
  throw new Error('TODO');
}

// L3
export function corpusBleu(pairs: CorpusPair[], opts: BleuOptions = {}): number {
  throw new Error('TODO');
}
