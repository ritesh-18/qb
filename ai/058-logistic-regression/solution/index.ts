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

const EPS = 1e-15;

// ---------- L1 ----------

/** Numerically stable: never computes exp of a large positive number. */
export function sigmoid(x: number): number {
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const e = Math.exp(x);
  return e / (1 + e);
}

export function logLoss(yTrue: number[], probs: number[]): number {
  if (yTrue.length !== probs.length) throw new RangeError('length mismatch');
  if (yTrue.length === 0) throw new RangeError('empty input');
  let s = 0;
  for (let i = 0; i < yTrue.length; i++) {
    const p = Math.min(1 - EPS, Math.max(EPS, probs[i]!)); // clamp so log(0) never happens
    s += yTrue[i] === 1 ? -Math.log(p) : -Math.log(1 - p);
  }
  return s / yTrue.length;
}

function validate(opts: TrainOptions) {
  if (!(opts.learningRate > 0)) throw new RangeError('learningRate must be > 0');
  if (!Number.isInteger(opts.epochs) || opts.epochs < 1) throw new RangeError('epochs must be an integer >= 1');
  if (!((opts.l2 ?? 0) >= 0)) throw new RangeError('l2 must be >= 0');
}

function checkX(X: number[][], n: number): number {
  if (X.length === 0) throw new RangeError('empty training set');
  if (X.length !== n) throw new RangeError(`length mismatch: ${X.length} rows vs ${n} labels`);
  const d = X[0]!.length;
  if (X.some((r) => r.length !== d)) throw new RangeError('rows have different feature counts');
  return d;
}

export class LogisticRegression {
  private w: number[] = [];
  private b = 0;
  private _loss: number[] = [];
  private fitted = false;
  private readonly opts: Required<TrainOptions>;

  constructor(opts: TrainOptions) {
    validate(opts);
    this.opts = { l2: 0, ...opts };
  }

  fit(X: number[][], y: number[]): this {
    const d = checkX(X, y.length);
    for (const v of y) if (v !== 0 && v !== 1) throw new RangeError(`labels must be 0 or 1, got ${v}`);
    const { learningRate: lr, epochs, l2 } = this.opts;
    const n = X.length;
    this.w = new Array(d).fill(0);
    this.b = 0;
    this._loss = [];
    for (let e = 0; e < epochs; e++) {
      const gw = new Array<number>(d).fill(0);
      let gb = 0;
      for (let i = 0; i < n; i++) {
        const err = this.proba(X[i]!) - y[i]!; // d(BCE)/d(logit) = p − y
        for (let j = 0; j < d; j++) gw[j]! += (err * X[i]![j]!) / n;
        gb += err / n;
      }
      for (let j = 0; j < d; j++) this.w[j] = this.w[j]! - lr * (gw[j]! + l2 * this.w[j]!);
      this.b -= lr * gb;
      this._loss.push(logLoss(y, X.map((r) => this.proba(r))));
    }
    this.fitted = true;
    return this;
  }

  predictProba(X: number[][]): number[] {
    this.ensureFitted();
    return X.map((r) => {
      if (r.length !== this.w.length) throw new RangeError(`expected ${this.w.length} features`);
      return this.proba(r);
    });
  }

  predict(X: number[][], threshold = 0.5): number[] {
    return this.predictProba(X).map((p) => (p >= threshold ? 1 : 0));
  }

  get weights(): number[] { return [...this.w]; }
  get bias(): number { return this.b; }
  get lossHistory(): number[] { return [...this._loss]; }

  private proba(r: number[]): number {
    let z = this.b;
    for (let j = 0; j < r.length; j++) z += this.w[j]! * r[j]!;
    return sigmoid(z);
  }

  private ensureFitted() {
    if (!this.fitted) throw new Error('model is not fitted');
  }
}

// ---------- L2 ----------

export function binaryMetrics(yTrue: number[], yPred: number[]): BinaryMetrics {
  if (yTrue.length !== yPred.length) throw new RangeError('length mismatch');
  if (yTrue.length === 0) throw new RangeError('empty input');
  let tp = 0, fp = 0, fn = 0, ok = 0;
  for (let i = 0; i < yTrue.length; i++) {
    if (yTrue[i] === yPred[i]) ok++;
    if (yPred[i] === 1 && yTrue[i] === 1) tp++;
    else if (yPred[i] === 1) fp++;
    else if (yTrue[i] === 1) fn++;
  }
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  return { accuracy: ok / yTrue.length, precision, recall, f1 };
}

// ---------- L3 ----------

/** Stable softmax: subtract the max logit first. */
function softmax(z: number[]): number[] {
  const m = Math.max(...z);
  const e = z.map((v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

export class SoftmaxRegression {
  private W: number[][] = []; // classes x features
  private bs: number[] = [];
  private _loss: number[] = [];
  private fitted = false;
  private readonly opts: Required<TrainOptions>;

  constructor(opts: TrainOptions) {
    validate(opts);
    this.opts = { l2: 0, ...opts };
  }

  fit(X: number[][], y: number[], numClasses?: number): this {
    const d = checkX(X, y.length);
    const k = numClasses ?? Math.max(...y) + 1;
    if (!Number.isInteger(k) || k < 2) throw new RangeError('need at least 2 classes');
    for (const v of y) if (!Number.isInteger(v) || v < 0 || v >= k) throw new RangeError(`label ${v} out of range`);

    const { learningRate: lr, epochs, l2 } = this.opts;
    const n = X.length;
    this.W = Array.from({ length: k }, () => new Array(d).fill(0));
    this.bs = new Array(k).fill(0);
    this._loss = [];
    for (let e = 0; e < epochs; e++) {
      const gW = Array.from({ length: k }, () => new Array<number>(d).fill(0));
      const gb = new Array<number>(k).fill(0);
      for (let i = 0; i < n; i++) {
        const p = this.proba(X[i]!);
        for (let c = 0; c < k; c++) {
          const err = p[c]! - (y[i] === c ? 1 : 0); // same "p − y" shape as the binary case
          for (let j = 0; j < d; j++) gW[c]![j]! += (err * X[i]![j]!) / n;
          gb[c]! += err / n;
        }
      }
      for (let c = 0; c < k; c++) {
        for (let j = 0; j < d; j++) this.W[c]![j] = this.W[c]![j]! - lr * (gW[c]![j]! + l2 * this.W[c]![j]!);
        this.bs[c] = this.bs[c]! - lr * gb[c]!;
      }
      let loss = 0;
      for (let i = 0; i < n; i++) loss -= Math.log(Math.max(EPS, this.proba(X[i]!)[y[i]!]!));
      this._loss.push(loss / n);
    }
    this.fitted = true;
    return this;
  }

  predictProba(X: number[][]): number[][] {
    if (!this.fitted) throw new Error('model is not fitted');
    return X.map((r) => {
      if (r.length !== this.W[0]!.length) throw new RangeError('wrong number of features');
      return this.proba(r);
    });
  }

  predict(X: number[][]): number[] {
    return this.predictProba(X).map((p) => p.indexOf(Math.max(...p)));
  }

  get weights(): number[][] { return this.W.map((r) => [...r]); }
  get biases(): number[] { return [...this.bs]; }
  get lossHistory(): number[] { return [...this._loss]; }

  private proba(r: number[]): number[] {
    return softmax(this.W.map((w, c) => w.reduce((s, wj, j) => s + wj * r[j]!, this.bs[c]!)));
  }
}
