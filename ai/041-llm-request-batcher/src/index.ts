// Write your solution here. Keep exported names and signatures.

export type ItemResult = number[] | Error;
export type EmbedBatchFn = (texts: string[]) => Promise<ItemResult[]>;

export interface BatcherOptions {
  embedBatch: EmbedBatchFn;
  maxBatchSize: number;
  maxWaitMs: number;
  // L2
  maxBatchTokens?: number;
  countTokens?: (text: string) => number;
  // L3
  maxRetries?: number;
}

// L2
export function planBatches(tokenCounts: number[], maxBatchSize: number, maxBatchTokens = Infinity): number[][] {
  throw new Error('TODO');
}

export class EmbedBatcher {
  constructor(opts: BatcherOptions) {
    throw new Error('TODO: implement EmbedBatcher');
  }

  // L1
  embed(text: string): Promise<number[]> {
    throw new Error('TODO');
  }

  async flush(): Promise<void> {
    throw new Error('TODO');
  }

  stats(): { batches: number; items: number } {
    throw new Error('TODO');
  }
}
