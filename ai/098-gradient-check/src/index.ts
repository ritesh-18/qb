// Write your solution here. Keep exported names and signatures.

type Operand = Value | number;

export class Value {
  data: number = 0;
  grad = 0;
  readonly op: string = '';
  readonly prev: readonly Value[] = [];

  constructor(data: number, prev: Value[] = [], op = '') {
    throw new Error('TODO: implement Value');
  }

  // L1
  add(other: Operand): Value {
    throw new Error('TODO');
  }

  mul(other: Operand): Value {
    throw new Error('TODO');
  }

  backward(): void {
    throw new Error('TODO');
  }

  // L2
  neg(): Value {
    throw new Error('TODO');
  }

  sub(other: Operand): Value {
    throw new Error('TODO');
  }

  pow(n: number): Value {
    throw new Error('TODO');
  }

  div(other: Operand): Value {
    throw new Error('TODO');
  }

  exp(): Value {
    throw new Error('TODO');
  }

  tanh(): Value {
    throw new Error('TODO');
  }

  relu(): Value {
    throw new Error('TODO');
  }

  topo(): Value[] {
    throw new Error('TODO');
  }

  zeroGrad(): void {
    throw new Error('TODO');
  }
}

// L3
export function numericalGradient(f: (xs: number[]) => number, xs: number[], eps = 1e-5): number[] {
  throw new Error('TODO');
}

export interface GradCheckResult {
  ok: boolean;
  maxRelError: number;
  analytic: number[];
  numeric: number[];
}

export function relativeError(a: number, b: number): number {
  throw new Error('TODO');
}

export function gradCheck(build: (vs: Value[]) => Value, xs: number[], opts: { eps?: number; tol?: number } = {}): GradCheckResult {
  throw new Error('TODO');
}
