type Operand = Value | number;

const lift = (x: Operand): Value => (x instanceof Value ? x : new Value(x));

export class Value {
  data: number;
  grad = 0;
  readonly op: string;
  readonly prev: readonly Value[];
  private backwardStep: () => void = () => {};

  constructor(data: number, prev: Value[] = [], op = '') {
    this.data = data;
    this.prev = prev;
    this.op = op;
  }

  // ---------- L1 ----------

  add(other: Operand): Value {
    const o = lift(other);
    const out = new Value(this.data + o.data, [this, o], '+');
    out.backwardStep = () => {
      this.grad += out.grad; // += so a node used twice gets both contributions
      o.grad += out.grad;
    };
    return out;
  }

  mul(other: Operand): Value {
    const o = lift(other);
    const out = new Value(this.data * o.data, [this, o], '*');
    out.backwardStep = () => {
      this.grad += o.data * out.grad;
      o.grad += this.data * out.grad;
    };
    return out;
  }

  /** Sets this.grad = 1 and pushes gradients to every node in the graph, each node exactly once. */
  backward(): void {
    const order = this.topo();
    this.grad = 1;
    for (let i = order.length - 1; i >= 0; i--) order[i]!.backwardStep();
  }

  // ---------- L2 ----------

  neg(): Value {
    return this.mul(-1);
  }

  sub(other: Operand): Value {
    return this.add(lift(other).neg());
  }

  pow(n: number): Value {
    const out = new Value(this.data ** n, [this], `**${n}`);
    out.backwardStep = () => {
      this.grad += n * this.data ** (n - 1) * out.grad;
    };
    return out;
  }

  div(other: Operand): Value {
    return this.mul(lift(other).pow(-1));
  }

  exp(): Value {
    const e = Math.exp(this.data);
    const out = new Value(e, [this], 'exp');
    out.backwardStep = () => {
      this.grad += e * out.grad;
    };
    return out;
  }

  tanh(): Value {
    const t = Math.tanh(this.data);
    const out = new Value(t, [this], 'tanh');
    out.backwardStep = () => {
      this.grad += (1 - t * t) * out.grad;
    };
    return out;
  }

  relu(): Value {
    const out = new Value(this.data > 0 ? this.data : 0, [this], 'relu');
    out.backwardStep = () => {
      this.grad += (this.data > 0 ? 1 : 0) * out.grad; // gradient at exactly 0 is taken as 0
    };
    return out;
  }

  /** Every node reachable from this one, children before parents, each exactly once. Iterative, so deep graphs don't overflow the stack. */
  topo(): Value[] {
    const order: Value[] = [];
    const seen = new Set<Value>();
    const stack: Array<[Value, boolean]> = [[this, false]];
    while (stack.length) {
      const [v, expanded] = stack.pop()!;
      if (expanded) {
        order.push(v);
        continue;
      }
      if (seen.has(v)) continue;
      seen.add(v);
      stack.push([v, true]);
      for (let i = v.prev.length - 1; i >= 0; i--) if (!seen.has(v.prev[i]!)) stack.push([v.prev[i]!, false]);
    }
    return order;
  }

  zeroGrad(): void {
    for (const v of this.topo()) v.grad = 0;
  }
}

// ---------- L3 ----------

export function numericalGradient(f: (xs: number[]) => number, xs: number[], eps = 1e-5): number[] {
  if (!(eps > 0)) throw new RangeError('eps must be > 0');
  return xs.map((_, i) => {
    const plus = [...xs], minus = [...xs];
    plus[i]! += eps;
    minus[i]! -= eps;
    return (f(plus) - f(minus)) / (2 * eps); // central difference: error is O(eps²)
  });
}

export interface GradCheckResult {
  ok: boolean;
  maxRelError: number;
  analytic: number[];
  numeric: number[];
}

export function relativeError(a: number, b: number): number {
  const denom = Math.abs(a) + Math.abs(b);
  return denom === 0 ? 0 : Math.abs(a - b) / Math.max(denom, 1e-12);
}

export function gradCheck(build: (vs: Value[]) => Value, xs: number[], opts: { eps?: number; tol?: number } = {}): GradCheckResult {
  const { eps = 1e-5, tol = 1e-6 } = opts;
  if (xs.length === 0) throw new RangeError('need at least one input');
  const leaves = xs.map((x) => new Value(x));
  build(leaves).backward();
  const analytic = leaves.map((v) => v.grad);
  const numeric = numericalGradient((p) => build(p.map((x) => new Value(x))).data, xs, eps);
  const maxRelError = Math.max(...analytic.map((a, i) => relativeError(a, numeric[i]!)));
  return { ok: maxRelError <= tol, maxRelError, analytic, numeric };
}
