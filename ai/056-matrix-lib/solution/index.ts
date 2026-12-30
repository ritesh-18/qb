export class ShapeError extends Error {
  override name = 'ShapeError';
}

type Operand = Matrix | number;

export class Matrix {
  readonly rows: number;
  readonly cols: number;
  /** Row-major storage: element (i, j) lives at data[i * cols + j]. */
  readonly data: Float64Array;

  constructor(rows: number, cols: number, data?: ArrayLike<number>) {
    if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || cols < 1) {
      throw new ShapeError(`invalid shape ${rows}x${cols}`);
    }
    if (data && data.length !== rows * cols) throw new ShapeError(`expected ${rows * cols} values, got ${data.length}`);
    this.rows = rows;
    this.cols = cols;
    this.data = data ? Float64Array.from(data) : new Float64Array(rows * cols);
  }

  static from(arr: number[][]): Matrix {
    if (arr.length === 0 || arr[0]!.length === 0) throw new ShapeError('empty matrix');
    const cols = arr[0]!.length;
    if (arr.some((r) => r.length !== cols)) throw new ShapeError('ragged rows');
    return new Matrix(arr.length, cols, arr.flat());
  }

  static zeros(rows: number, cols: number): Matrix {
    return new Matrix(rows, cols);
  }

  get shape(): [number, number] {
    return [this.rows, this.cols];
  }

  get(i: number, j: number): number {
    this.check(i, j);
    return this.data[i * this.cols + j]!;
  }

  set(i: number, j: number, v: number): void {
    this.check(i, j);
    this.data[i * this.cols + j] = v;
  }

  toArray(): number[][] {
    return Array.from({ length: this.rows }, (_, i) => Array.from(this.data.subarray(i * this.cols, (i + 1) * this.cols)));
  }

  private check(i: number, j: number) {
    if (!Number.isInteger(i) || !Number.isInteger(j) || i < 0 || j < 0 || i >= this.rows || j >= this.cols) {
      throw new RangeError(`index (${i}, ${j}) out of range for ${this.rows}x${this.cols}`);
    }
  }

  // ---------- L1 ----------

  matmul(other: Matrix): Matrix {
    if (this.cols !== other.rows) {
      throw new ShapeError(`cannot matmul ${this.rows}x${this.cols} by ${other.rows}x${other.cols}`);
    }
    const n = this.rows, k = this.cols, m = other.cols;
    const out = new Matrix(n, m);
    const a = this.data, b = other.data, o = out.data;
    for (let i = 0; i < n; i++) {
      for (let p = 0; p < k; p++) {
        const x = a[i * k + p]!;
        for (let j = 0; j < m; j++) o[i * m + j]! += x * b[p * m + j]!;
      }
    }
    return out;
  }

  transpose(): Matrix {
    const out = new Matrix(this.cols, this.rows);
    for (let i = 0; i < this.rows; i++) {
      for (let j = 0; j < this.cols; j++) out.data[j * this.rows + i] = this.data[i * this.cols + j]!;
    }
    return out;
  }

  // ---------- L2: broadcasting ----------

  add(other: Operand): Matrix { return this.zip(other, (a, b) => a + b); }
  sub(other: Operand): Matrix { return this.zip(other, (a, b) => a - b); }
  mul(other: Operand): Matrix { return this.zip(other, (a, b) => a * b); }
  div(other: Operand): Matrix { return this.zip(other, (a, b) => a / b); }

  map(fn: (x: number) => number): Matrix {
    return new Matrix(this.rows, this.cols, this.data.map(fn));
  }

  /** axis 0 sums down the columns (→ 1 x cols), axis 1 across rows (→ rows x 1), none → a number. */
  sum(): number;
  sum(axis: 0 | 1): Matrix;
  sum(axis?: 0 | 1): Matrix | number {
    if (axis === undefined) return this.data.reduce((s, x) => s + x, 0);
    const out = axis === 0 ? new Matrix(1, this.cols) : new Matrix(this.rows, 1);
    for (let i = 0; i < this.rows; i++) {
      for (let j = 0; j < this.cols; j++) out.data[axis === 0 ? j : i]! += this.data[i * this.cols + j]!;
    }
    return out;
  }

  mean(): number;
  mean(axis: 0 | 1): Matrix;
  mean(axis?: 0 | 1): Matrix | number {
    if (axis === undefined) return this.sum() / this.data.length;
    return this.sum(axis).div(axis === 0 ? this.rows : this.cols);
  }

  private zip(other: Operand, fn: (a: number, b: number) => number): Matrix {
    const b = typeof other === 'number' ? new Matrix(1, 1, [other]) : other;
    const rows = broadcastDim(this.rows, b.rows, this, b);
    const cols = broadcastDim(this.cols, b.cols, this, b);
    const out = new Matrix(rows, cols);
    for (let i = 0; i < rows; i++) {
      // A dimension of size 1 is "stretched": always read index 0 along it.
      const ai = this.rows === 1 ? 0 : i, bi = b.rows === 1 ? 0 : i;
      for (let j = 0; j < cols; j++) {
        const aj = this.cols === 1 ? 0 : j, bj = b.cols === 1 ? 0 : j;
        out.data[i * cols + j] = fn(this.data[ai * this.cols + aj]!, b.data[bi * b.cols + bj]!);
      }
    }
    return out;
  }
}

function broadcastDim(x: number, y: number, a: Matrix, b: Matrix): number {
  if (x === y || y === 1) return x;
  if (x === 1) return y;
  throw new ShapeError(`cannot broadcast ${a.rows}x${a.cols} with ${b.rows}x${b.cols}`);
}

// ---------- L3: numerics ----------

/** Error function, Abramowitz & Stegun 7.1.26 (max error about 1.5e-7). */
export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  return sign * (1 - poly * Math.exp(-ax * ax));
}

export function gelu(x: Matrix, approximate: 'none' | 'tanh' = 'none'): Matrix {
  if (approximate === 'tanh') {
    const c = Math.sqrt(2 / Math.PI);
    // Math.tanh saturates to ±1; a hand-written (e^2u - 1)/(e^2u + 1) would give Infinity/Infinity = NaN.
    return x.map((v) => 0.5 * v * (1 + Math.tanh(c * (v + 0.044715 * v * v * v))));
  }
  return x.map((v) => 0.5 * v * (1 + erf(v / Math.SQRT2)));
}

export function layerNorm(x: Matrix, gamma: number[], beta: number[], eps = 1e-5): Matrix {
  if (gamma.length !== x.cols || beta.length !== x.cols) {
    throw new ShapeError(`gamma and beta must have length ${x.cols}`);
  }
  const out = new Matrix(x.rows, x.cols);
  const n = x.cols;
  for (let i = 0; i < x.rows; i++) {
    const row = x.data.subarray(i * n, (i + 1) * n);
    let mean = 0;
    for (const v of row) mean += v;
    mean /= n;
    // Two passes: subtract the mean first. E[x²] − E[x]² cancels catastrophically for large values.
    let variance = 0;
    for (const v of row) variance += (v - mean) ** 2;
    variance /= n;
    const inv = 1 / Math.sqrt(variance + eps);
    for (let j = 0; j < n; j++) out.data[i * n + j] = (row[j]! - mean) * inv * gamma[j]! + beta[j]!;
  }
  return out;
}
