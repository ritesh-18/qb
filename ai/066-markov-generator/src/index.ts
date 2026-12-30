// Write your solution here. Keep exported names and signatures.

export type StopReason = 'stop' | 'max' | 'dead-end' | 'overlap'; // 'overlap' is L3
export type GenerateResult = { text: string; words: string[]; stoppedBy: StopReason };
export type GenerateOptions = {
  rng: () => number;
  maxWords?: number;
  start?: string[];
  stopTokens?: string[];
  // L3
  temperature?: number;
  maxOverlap?: number;
};

export class MarkovChain {
  readonly order: number = 0;

  constructor(order = 1) {
    throw new Error('TODO');
  }

  // ---------- L1 ----------

  train(text: string): void {
    throw new Error('TODO');
  }

  transitions(state: string[]): Map<string, number> {
    throw new Error('TODO');
  }

  get startStates(): string[][] {
    throw new Error('TODO');
  }

  // ---------- L2 (+ L3 options) ----------

  generate(opts: GenerateOptions): GenerateResult {
    throw new Error('TODO');
  }
}
