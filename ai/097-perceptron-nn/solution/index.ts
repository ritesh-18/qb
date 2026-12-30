/** mulberry32: a tiny seeded PRNG returning floats in [0, 1). */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function checkData(X: number[][], y: number[], inputs: number): void {
  if (X.length !== y.length) throw new RangeError('X and y must have the same length');
  if (X.length === 0) throw new RangeError('no training data');
  for (const x of X) if (x.length !== inputs) throw new RangeError(`expected ${inputs} inputs`);
  for (const t of y) if (t !== 0 && t !== 1) throw new RangeError('labels must be 0 or 1');
}

// ---------- L1 ----------

export class Perceptron {
  private w: number[];
  private b = 0;

  constructor(private readonly inputs: number) {
    if (!Number.isInteger(inputs) || inputs < 1) throw new RangeError('inputs must be a positive integer');
    this.w = new Array<number>(inputs).fill(0);
  }

  get weights(): number[] {
    return [...this.w];
  }

  get bias(): number {
    return this.b;
  }

  predict(x: number[]): 0 | 1 {
    if (x.length !== this.inputs) throw new RangeError(`expected ${this.inputs} inputs`);
    return this.w.reduce((s, wi, i) => s + wi * x[i]!, this.b) > 0 ? 1 : 0;
  }

  train(X: number[][], y: number[], opts: { epochs?: number; lr?: number } = {}): { converged: boolean; epochs: number; errors: number[] } {
    const { epochs = 100, lr = 1 } = opts;
    checkData(X, y, this.inputs);
    const errors: number[] = [];
    for (let e = 1; e <= epochs; e++) {
      let mistakes = 0;
      X.forEach((x, i) => {
        const err = y[i]! - this.predict(x);
        if (err !== 0) {
          mistakes++;
          this.w = this.w.map((wi, j) => wi + lr * err * x[j]!);
          this.b += lr * err;
        }
      });
      errors.push(mistakes);
      if (mistakes === 0) return { converged: true, epochs: e, errors };
    }
    return { converged: false, epochs, errors };
  }
}

// ---------- L2 / L3 ----------

export interface MLPParams {
  W1: number[][]; // hidden × inputs
  b1: number[]; // hidden
  W2: number[]; // hidden (one output)
  b2: number;
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
const EPS = 1e-12;

export class MLP {
  private p: MLPParams;
  private readonly rng: () => number;
  readonly inputs: number;
  readonly hidden: number;

  constructor(opts: { inputs: number; hidden: number; seed?: number }) {
    const { inputs, hidden, seed = 1 } = opts;
    if (!Number.isInteger(inputs) || inputs < 1 || !Number.isInteger(hidden) || hidden < 1) {
      throw new RangeError('inputs and hidden must be positive integers');
    }
    this.inputs = inputs;
    this.hidden = hidden;
    this.rng = createRng(seed);
    // Xavier/Glorot uniform init; random weights break the symmetry between hidden units.
    const lim1 = Math.sqrt(6 / (inputs + hidden));
    const lim2 = Math.sqrt(6 / (hidden + 1));
    const u = (lim: number) => (this.rng() * 2 - 1) * lim;
    this.p = {
      W1: Array.from({ length: hidden }, () => Array.from({ length: inputs }, () => u(lim1))),
      b1: new Array<number>(hidden).fill(0),
      W2: Array.from({ length: hidden }, () => u(lim2)),
      b2: 0,
    };
  }

  getParams(): MLPParams {
    return structuredClone(this.p);
  }

  setParams(p: MLPParams): void {
    this.p = structuredClone(p);
  }

  private hiddenOf(x: number[]): number[] {
    if (x.length !== this.inputs) throw new RangeError(`expected ${this.inputs} inputs`);
    return this.p.W1.map((row, j) => Math.tanh(row.reduce((s, w, i) => s + w * x[i]!, this.p.b1[j]!)));
  }

  forward(x: number[]): number {
    const h = this.hiddenOf(x);
    return sigmoid(h.reduce((s, hj, j) => s + hj * this.p.W2[j]!, this.p.b2));
  }

  predict(x: number[]): 0 | 1 {
    return this.forward(x) >= 0.5 ? 1 : 0;
  }

  /** Mean binary cross-entropy. */
  loss(X: number[][], y: number[]): number {
    checkData(X, y, this.inputs);
    let total = 0;
    X.forEach((x, n) => {
      const p = Math.min(1 - EPS, Math.max(EPS, this.forward(x)));
      total += -(y[n]! * Math.log(p) + (1 - y[n]!) * Math.log(1 - p));
    });
    return total / X.length;
  }

  /** Gradient of the mean loss with respect to every parameter (backpropagation). */
  gradients(X: number[][], y: number[]): MLPParams {
    checkData(X, y, this.inputs);
    const g: MLPParams = {
      W1: this.p.W1.map((r) => r.map(() => 0)),
      b1: this.p.b1.map(() => 0),
      W2: this.p.W2.map(() => 0),
      b2: 0,
    };
    const N = X.length;
    X.forEach((x, n) => {
      const h = this.hiddenOf(x);
      const out = sigmoid(h.reduce((s, hj, j) => s + hj * this.p.W2[j]!, this.p.b2));
      const dz = (out - y[n]!) / N; // sigmoid + cross-entropy simplify to (p - y)
      g.b2 += dz;
      h.forEach((hj, j) => {
        g.W2[j]! += dz * hj;
        const dpre = dz * this.p.W2[j]! * (1 - hj * hj); // tanh' = 1 - tanh²
        g.b1[j]! += dpre;
        x.forEach((xi, i) => (g.W1[j]![i]! += dpre * xi));
      });
    });
    return g;
  }

  /** One gradient-descent step on the given batch. Returns the batch loss before the update. */
  step(X: number[][], y: number[], lr: number): number {
    const before = this.loss(X, y);
    const g = this.gradients(X, y);
    this.p.W1 = this.p.W1.map((r, j) => r.map((w, i) => w - lr * g.W1[j]![i]!));
    this.p.b1 = this.p.b1.map((b, j) => b - lr * g.b1[j]!);
    this.p.W2 = this.p.W2.map((w, j) => w - lr * g.W2[j]!);
    this.p.b2 -= lr * g.b2;
    return before;
  }

  /** L3: mini-batch SGD. Returns the full-dataset loss after each epoch. */
  train(X: number[][], y: number[], opts: { epochs: number; lr: number; batchSize?: number; shuffle?: boolean }): number[] {
    checkData(X, y, this.inputs);
    const { epochs, lr, batchSize = X.length, shuffle = true } = opts;
    if (!Number.isInteger(batchSize) || batchSize < 1) throw new RangeError('batchSize must be a positive integer');
    if (!Number.isInteger(epochs) || epochs < 1) throw new RangeError('epochs must be a positive integer');
    const order = X.map((_, i) => i);
    const losses: number[] = [];
    for (let e = 0; e < epochs; e++) {
      if (shuffle) {
        for (let i = order.length - 1; i > 0; i--) {
          const j = Math.floor(this.rng() * (i + 1)); // Fisher-Yates with the seeded rng
          [order[i], order[j]] = [order[j]!, order[i]!];
        }
      }
      for (let s = 0; s < order.length; s += batchSize) {
        const idx = order.slice(s, s + batchSize);
        this.step(idx.map((i) => X[i]!), idx.map((i) => y[i]!), lr);
      }
      losses.push(this.loss(X, y));
    }
    return losses;
  }
}
