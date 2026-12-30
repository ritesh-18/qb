// Write your solution here. Keep exported names and signatures.

export interface TrainOptions {
  learningRate: number;
  epochs: number;
  /** L2: penalty lambda; loss = data loss + (lambda / 2) * ||W||² (biases not penalised). Default 0. */
  l2?: number;
}

export interface BinaryMetrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
}

// L1
export function sigmoid(x: number): number {
  throw new Error('TODO');
}

// L1
export function logLoss(yTrue: number[], probs: number[]): number {
  throw new Error('TODO');
}

// L1 (the l2 option: L2)
export class LogisticRegression {
  constructor(opts: TrainOptions) {
    throw new Error('TODO');
  }

  fit(X: number[][], y: number[]): this {
    throw new Error('TODO');
  }

  predictProba(X: number[][]): number[] {
    throw new Error('TODO');
  }

  /** The threshold argument is L2. */
  predict(X: number[][], threshold = 0.5): number[] {
    throw new Error('TODO');
  }

  get weights(): number[] {
    throw new Error('TODO');
  }

  get bias(): number {
    throw new Error('TODO');
  }

  get lossHistory(): number[] {
    throw new Error('TODO');
  }
}

// L2
export function binaryMetrics(yTrue: number[], yPred: number[]): BinaryMetrics {
  throw new Error('TODO');
}

// L3
export class SoftmaxRegression {
  constructor(opts: TrainOptions) {
    throw new Error('TODO');
  }

  fit(X: number[][], y: number[], numClasses?: number): this {
    throw new Error('TODO');
  }

  predictProba(X: number[][]): number[][] {
    throw new Error('TODO');
  }

  predict(X: number[][]): number[] {
    throw new Error('TODO');
  }

  /** One weight row per class: weights[c][j]. */
  get weights(): number[][] {
    throw new Error('TODO');
  }

  get biases(): number[] {
    throw new Error('TODO');
  }

  get lossHistory(): number[] {
    throw new Error('TODO');
  }
}
