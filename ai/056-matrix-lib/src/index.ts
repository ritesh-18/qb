// Write your solution here. Keep exported names and signatures.

export class ShapeError extends Error {
  override name = 'ShapeError';
}

type Operand = Matrix | number;

export class Matrix {
  readonly rows!: number;
  readonly cols!: number;
  /** Row-major storage: element (i, j) lives at data[i * cols + j]. */
  readonly data!: Float64Array;

  // L1
  constructor(rows: number, cols: number, data?: ArrayLike<number>) {
    throw new Error('TODO');
  }

  static from(arr: number[][]): Matrix {
    throw new Error('TODO');
  }

  static zeros(rows: number, cols: number): Matrix {
    throw new Error('TODO');
  }

  get shape(): [number, number] {
    throw new Error('TODO');
  }

  get(i: number, j: number): number {
    throw new Error('TODO');
  }

  set(i: number, j: number, v: number): void {
    throw new Error('TODO');
  }

  toArray(): number[][] {
    throw new Error('TODO');
  }

  matmul(other: Matrix): Matrix {
    throw new Error('TODO');
  }

  transpose(): Matrix {
    throw new Error('TODO');
  }

  // L1: same shape only. L2: scalars and broadcasting.
  add(other: Operand): Matrix {
    throw new Error('TODO');
  }

  // L2
  sub(other: Operand): Matrix {
    throw new Error('TODO');
  }

  mul(other: Operand): Matrix {
    throw new Error('TODO');
  }

  div(other: Operand): Matrix {
    throw new Error('TODO');
  }

  map(fn: (x: number) => number): Matrix {
    throw new Error('TODO');
  }

  sum(): number;
  sum(axis: 0 | 1): Matrix;
  sum(axis?: 0 | 1): Matrix | number {
    throw new Error('TODO');
  }

  mean(): number;
  mean(axis: 0 | 1): Matrix;
  mean(axis?: 0 | 1): Matrix | number {
    throw new Error('TODO');
  }
}

// L3
export function erf(x: number): number {
  throw new Error('TODO');
}

// L3
export function gelu(x: Matrix, approximate: 'none' | 'tanh' = 'none'): Matrix {
  throw new Error('TODO');
}

// L3
export function layerNorm(x: Matrix, gamma: number[], beta: number[], eps = 1e-5): Matrix {
  throw new Error('TODO');
}
