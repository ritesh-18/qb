// Write your solution here. Keep exported names and signatures.

export type Example = { id: string; input: string; output: string; label?: string };
export type Embedder = (text: string) => number[];
export type CountTokens = (text: string) => number;

export type BudgetOptions = { k: number; maxTokens: number; countTokens: CountTokens };
export type DiverseOptions = {
  k: number;
  lambda?: number; // default 0.5
  maxPerLabel?: number; // default: no cap
  maxTokens?: number; // default: no budget
  countTokens?: CountTokens; // required when maxTokens is set
};

// L1
export function cosine(a: number[], b: number[]): number {
  throw new Error('TODO');
}

// L2
export function formatExample(e: Example): string {
  throw new Error('TODO');
}

export class FewShotSelector {
  constructor(examples: Example[], embed: Embedder) {
    throw new Error('TODO: implement FewShotSelector');
  }

  get size(): number {
    throw new Error('TODO');
  }

  // L1
  select(query: string, k: number): Example[] {
    throw new Error('TODO');
  }

  // L2
  selectWithinBudget(query: string, opts: BudgetOptions): Example[] {
    throw new Error('TODO');
  }

  // L3
  selectDiverse(query: string, opts: DiverseOptions): Example[] {
    throw new Error('TODO');
  }
}
