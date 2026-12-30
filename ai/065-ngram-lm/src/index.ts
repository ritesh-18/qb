// Write your solution here. Keep exported names and signatures.

export const BOS = '<s>';
export const EOS = '</s>';

export type GenerateOptions = { rng: () => number; maxTokens?: number; prefix?: string[] };

export class NGramModel {
  readonly order: number = 0;
  readonly k: number = 0;

  constructor(order = 2, opts: { k?: number } = {}) {
    throw new Error('TODO');
  }

  // ---------- L1 ----------

  train(sentences: string[][]): void {
    throw new Error('TODO');
  }

  count(context: string[], word: string): number {
    throw new Error('TODO');
  }

  contextCount(context: string[]): number {
    throw new Error('TODO');
  }

  // L1 (k = 0) and L2 (k > 0)
  prob(context: string[], word: string): number {
    throw new Error('TODO');
  }

  // ---------- L2 ----------

  get vocabSize(): number {
    throw new Error('TODO');
  }

  perplexity(sentences: string[][]): number {
    throw new Error('TODO');
  }

  // ---------- L3 ----------

  nextCounts(context: string[]): { contextUsed: string[]; counts: Map<string, number> } {
    throw new Error('TODO');
  }

  generate(opts: GenerateOptions): string[] {
    throw new Error('TODO');
  }
}
