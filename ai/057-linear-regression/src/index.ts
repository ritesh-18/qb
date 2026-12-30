// Write your solution here. Keep exported names and signatures.

export interface SimpleFit {
  slope: number;
  intercept: number;
}

export interface LinearRegressionOptions {
  learningRate: number;
  epochs: number;
  /** Standardise each feature to mean 0, std 1 before training. Default true. */
  normalize?: boolean;
  /** L3: ridge penalty lambda; loss = MSE + lambda * ||w||² (bias not penalised). Default 0. */
  l2?: number;
  /** L3: stop after this many epochs without validation improvement. Default Infinity. */
  patience?: number;
  /** L3: an improvement must be larger than this to count. Default 0. */
  minDelta?: number;
}

export interface Dataset {
  X: number[][];
  y: number[];
}

// L1
export function fitSimple(xs: number[], ys: number[]): SimpleFit {
  throw new Error('TODO');
}

// L1
export function mse(yTrue: number[], yPred: number[]): number {
  throw new Error('TODO');
}

// L1
export function r2Score(yTrue: number[], yPred: number[]): number {
  throw new Error('TODO');
}

// L2
export class LinearRegression {
  constructor(opts: LinearRegressionOptions) {
    throw new Error('TODO');
  }

  /** `validation` is L3 (early stopping). */
  fit(X: number[][], y: number[], validation?: Dataset): this {
    throw new Error('TODO');
  }

  predict(X: number[][]): number[] {
    throw new Error('TODO');
  }

  /** Weights in the ORIGINAL feature scale. */
  get weights(): number[] {
    throw new Error('TODO');
  }

  get bias(): number {
    throw new Error('TODO');
  }

  get lossHistory(): number[] {
    throw new Error('TODO');
  }

  // L3
  get valLossHistory(): number[] {
    throw new Error('TODO');
  }

  get bestEpoch(): number {
    throw new Error('TODO');
  }

  get epochsRun(): number {
    throw new Error('TODO');
  }
}
