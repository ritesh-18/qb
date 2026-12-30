// Write your solution here. Keep exported names and signatures.

/** Seeded PRNG returning floats in [0, 1). (L3, but the MLP uses it from L2.) */
export function createRng(seed: number): () => number {
  throw new Error('TODO');
}

// L1
export class Perceptron {
  constructor(inputs: number) {
    throw new Error('TODO: implement Perceptron');
  }

  get weights(): number[] {
    throw new Error('TODO');
  }

  get bias(): number {
    throw new Error('TODO');
  }

  predict(x: number[]): 0 | 1 {
    throw new Error('TODO');
  }

  train(X: number[][], y: number[], opts: { epochs?: number; lr?: number } = {}): { converged: boolean; epochs: number; errors: number[] } {
    throw new Error('TODO');
  }
}

export interface MLPParams {
  W1: number[][]; // hidden × inputs
  b1: number[]; // hidden
  W2: number[]; // hidden (one output)
  b2: number;
}

// L2
export class MLP {
  readonly inputs: number = 0;
  readonly hidden: number = 0;

  constructor(opts: { inputs: number; hidden: number; seed?: number }) {
    throw new Error('TODO: implement MLP');
  }

  getParams(): MLPParams {
    throw new Error('TODO');
  }

  setParams(p: MLPParams): void {
    throw new Error('TODO');
  }

  forward(x: number[]): number {
    throw new Error('TODO');
  }

  predict(x: number[]): 0 | 1 {
    throw new Error('TODO');
  }

  loss(X: number[][], y: number[]): number {
    throw new Error('TODO');
  }

  gradients(X: number[][], y: number[]): MLPParams {
    throw new Error('TODO');
  }

  step(X: number[][], y: number[], lr: number): number {
    throw new Error('TODO');
  }

  // L2 (full batch) and L3 (mini-batch with seeded shuffling)
  train(X: number[][], y: number[], opts: { epochs: number; lr: number; batchSize?: number; shuffle?: boolean }): number[] {
    throw new Error('TODO');
  }
}
