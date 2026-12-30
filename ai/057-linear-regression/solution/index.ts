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

// ---------- L1 ----------

function checkPair(a: number[], b: number[]) {
  if (a.length !== b.length) throw new RangeError(`length mismatch: ${a.length} vs ${b.length}`);
}

export function fitSimple(xs: number[], ys: number[]): SimpleFit {
  checkPair(xs, ys);
  if (xs.length < 2) throw new RangeError('need at least 2 points');
  const n = xs.length;
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = ys.reduce((s, y) => s + y, 0) / n;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) ** 2;
  }
  if (sxx === 0) throw new RangeError('all x values are equal: the slope is undefined');
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx };
}

export function mse(yTrue: number[], yPred: number[]): number {
  checkPair(yTrue, yPred);
  if (yTrue.length === 0) throw new RangeError('empty input');
  return yTrue.reduce((s, y, i) => s + (yPred[i]! - y) ** 2, 0) / yTrue.length;
}

export function r2Score(yTrue: number[], yPred: number[]): number {
  checkPair(yTrue, yPred);
  if (yTrue.length === 0) throw new RangeError('empty input');
  const mean = yTrue.reduce((s, y) => s + y, 0) / yTrue.length;
  let ssRes = 0, ssTot = 0;
  for (let i = 0; i < yTrue.length; i++) {
    ssRes += (yTrue[i]! - yPred[i]!) ** 2;
    ssTot += (yTrue[i]! - mean) ** 2;
  }
  if (ssTot === 0) return ssRes === 0 ? 1 : 0;
  return 1 - ssRes / ssTot;
}

// ---------- L2 + L3 ----------

export class LinearRegression {
  private readonly opts: Required<LinearRegressionOptions>;
  private w: number[] = []; // in normalised space
  private b = 0;
  private means: number[] = [];
  private stds: number[] = [];
  private _loss: number[] = [];
  private _valLoss: number[] = [];
  private _bestEpoch = -1;
  private fitted = false;

  constructor(opts: LinearRegressionOptions) {
    const o = { normalize: true, l2: 0, patience: Infinity, minDelta: 0, ...opts };
    if (!(o.learningRate > 0)) throw new RangeError('learningRate must be > 0');
    if (!Number.isInteger(o.epochs) || o.epochs < 1) throw new RangeError('epochs must be an integer >= 1');
    if (!(o.l2 >= 0)) throw new RangeError('l2 must be >= 0');
    this.opts = o;
  }

  fit(X: number[][], y: number[], validation?: Dataset): this {
    if (X.length !== y.length) throw new RangeError(`length mismatch: ${X.length} rows vs ${y.length} targets`);
    if (X.length === 0) throw new RangeError('empty training set');
    const d = X[0]!.length;
    if (X.some((r) => r.length !== d)) throw new RangeError('rows have different feature counts');

    // Standardisation statistics come from the TRAINING data only.
    this.means = new Array(d).fill(0);
    this.stds = new Array(d).fill(1);
    if (this.opts.normalize) {
      for (let j = 0; j < d; j++) {
        const col = X.map((r) => r[j]!);
        const m = col.reduce((s, v) => s + v, 0) / col.length;
        const sd = Math.sqrt(col.reduce((s, v) => s + (v - m) ** 2, 0) / col.length);
        this.means[j] = m;
        this.stds[j] = sd === 0 ? 1 : sd; // constant column: avoid dividing by zero
      }
    }
    const Xn = X.map((r) => this.scale(r));
    const Vn = validation ? validation.X.map((r) => this.scale(r)) : undefined;

    const n = X.length;
    const { learningRate: lr, epochs, l2, patience, minDelta } = this.opts;
    this.w = new Array(d).fill(0);
    this.b = 0;
    this._loss = [];
    this._valLoss = [];
    this._bestEpoch = -1;
    let best = { loss: Infinity, w: this.w, b: this.b };

    for (let epoch = 0; epoch < epochs; epoch++) {
      const err = Xn.map((r, i) => this.dot(r) - y[i]!);
      const gw = new Array<number>(d).fill(0);
      let gb = 0;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < d; j++) gw[j]! += (2 / n) * err[i]! * Xn[i]![j]!;
        gb += (2 / n) * err[i]!;
      }
      for (let j = 0; j < d; j++) this.w[j] = this.w[j]! - lr * (gw[j]! + 2 * l2 * this.w[j]!);
      this.b -= lr * gb;

      this._loss.push(mse(y, Xn.map((r) => this.dot(r))));

      if (Vn && validation) {
        const v = mse(validation.y, Vn.map((r) => this.dot(r)));
        this._valLoss.push(v);
        if (v < best.loss - minDelta) {
          best = { loss: v, w: [...this.w], b: this.b };
          this._bestEpoch = epoch;
        } else if (epoch - this._bestEpoch >= patience) {
          break;
        }
      }
    }
    if (validation && this._bestEpoch >= 0) {
      this.w = best.w; // restore the weights from the best validation epoch
      this.b = best.b;
    }
    this.fitted = true;
    return this;
  }

  predict(X: number[][]): number[] {
    if (!this.fitted) throw new Error('model is not fitted');
    return X.map((r) => {
      if (r.length !== this.w.length) throw new RangeError(`expected ${this.w.length} features, got ${r.length}`);
      return this.dot(this.scale(r));
    });
  }

  /** Weights in the ORIGINAL feature scale. */
  get weights(): number[] {
    return this.w.map((w, j) => w / this.stds[j]!);
  }

  get bias(): number {
    return this.b - this.w.reduce((s, w, j) => s + (w * this.means[j]!) / this.stds[j]!, 0);
  }

  get lossHistory(): number[] {
    return [...this._loss];
  }

  get valLossHistory(): number[] {
    return [...this._valLoss];
  }

  get bestEpoch(): number {
    return this._bestEpoch;
  }

  get epochsRun(): number {
    return this._loss.length;
  }

  private scale(r: number[]): number[] {
    return r.map((v, j) => (v - this.means[j]!) / this.stds[j]!);
  }

  private dot(r: number[]): number {
    let s = this.b;
    for (let j = 0; j < r.length; j++) s += this.w[j]! * r[j]!;
    return s;
  }
}
