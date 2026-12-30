export type Vec = ArrayLike<number>;
export type Hit = { index: number; score: number };
export type QuantizedVec = { data: Int8Array; scale: number };

// ---------- L1 ----------

function sameLength(a: Vec, b: Vec) {
  if (a.length !== b.length) throw new RangeError(`length mismatch: ${a.length} vs ${b.length}`);
}

export function dot(a: Vec, b: Vec): number {
  sameLength(a, b);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!;
  return s;
}

export function norm(a: Vec): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * a[i]!;
  return Math.sqrt(s);
}

/** Cosine similarity in [-1, 1]. Defined as 0 when either vector is all zeros. */
export function cosine(a: Vec, b: Vec): number {
  sameLength(a, b);
  const na = norm(a);
  const nb = norm(b);
  if (na === 0 || nb === 0) return 0;
  return dot(a, b) / (na * nb);
}

export function normalize(a: Vec): number[] {
  const n = norm(a);
  return Array.from(a, (x) => (n === 0 ? 0 : x / n));
}

// ---------- L2 ----------

/** Keeps the k best hits. The root is the worst kept hit, so a better candidate replaces it in O(log k). */
class TopK {
  private heap: Hit[] = [];
  constructor(private readonly k: number) {}

  // a is worse than b: lower score, or same score and later index
  private worse(a: Hit, b: Hit) {
    return a.score < b.score || (a.score === b.score && a.index > b.index);
  }

  push(h: Hit) {
    if (this.k <= 0) return;
    const heap = this.heap;
    if (heap.length < this.k) {
      heap.push(h);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (!this.worse(heap[i]!, heap[p]!)) break;
        [heap[i], heap[p]] = [heap[p]!, heap[i]!];
        i = p;
      }
    } else if (this.worse(heap[0]!, h)) {
      heap[0] = h;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && this.worse(heap[l]!, heap[m]!)) m = l;
        if (r < heap.length && this.worse(heap[r]!, heap[m]!)) m = r;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m]!, heap[i]!];
        i = m;
      }
    }
  }

  sorted(): Hit[] {
    return [...this.heap].sort((a, b) => b.score - a.score || a.index - b.index);
  }
}

/** Unit-length Float32Array copy of `v` (all zeros stays all zeros). */
function unitF32(v: Vec): Float32Array {
  const n = norm(v);
  const out = new Float32Array(v.length);
  if (n > 0) for (let i = 0; i < v.length; i++) out[i] = v[i]! / n;
  return out;
}

export class VectorMatrix {
  private data: Float32Array;
  private rows = 0;

  constructor(readonly dim: number, capacity = 16) {
    if (!Number.isInteger(dim) || dim < 1) throw new RangeError('dim must be a positive integer');
    this.data = new Float32Array(dim * Math.max(1, capacity));
  }

  get size(): number {
    return this.rows;
  }

  /** Stores the vector normalized, so search is just a dot product. Returns its row index. */
  add(v: Vec): number {
    if (v.length !== this.dim) throw new RangeError(`expected dim ${this.dim}, got ${v.length}`);
    if ((this.rows + 1) * this.dim > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2); // amortized O(1) appends
      bigger.set(this.data);
      this.data = bigger;
    }
    this.data.set(unitF32(v), this.rows * this.dim);
    return this.rows++;
  }

  row(i: number): Float32Array {
    if (!Number.isInteger(i) || i < 0 || i >= this.rows) throw new RangeError(`row ${i} out of range`);
    return this.data.slice(i * this.dim, (i + 1) * this.dim);
  }

  topK(query: Vec, k: number): Hit[] {
    if (query.length !== this.dim) throw new RangeError(`expected dim ${this.dim}, got ${query.length}`);
    const q = unitF32(query);
    const best = new TopK(Math.min(k, this.rows));
    const d = this.dim, data = this.data;
    for (let r = 0; r < this.rows; r++) {
      let s = 0;
      const off = r * d;
      for (let i = 0; i < d; i++) s += data[off + i]! * q[i]!;
      best.push({ index: r, score: s });
    }
    return best.sorted();
  }

  topKBatch(queries: Vec[], k: number): Hit[][] {
    return queries.map((q) => this.topK(q, k));
  }

  bytes(): number {
    return this.rows * this.dim * 4;
  }
}

// ---------- L3 ----------

/** Symmetric int8 quantization: x ≈ data[i] * scale, with scale = max|x| / 127. */
export function quantizeInt8(v: Vec): QuantizedVec {
  let maxAbs = 0;
  for (let i = 0; i < v.length; i++) maxAbs = Math.max(maxAbs, Math.abs(v[i]!));
  const scale = maxAbs / 127;
  const data = new Int8Array(v.length);
  if (scale > 0) {
    for (let i = 0; i < v.length; i++) data[i] = Math.max(-127, Math.min(127, Math.round(v[i]! / scale)));
  }
  return { data, scale };
}

export function dequantize(q: QuantizedVec): Float32Array {
  return Float32Array.from(q.data, (x) => x * q.scale);
}

export class Int8Matrix {
  private readonly rowsData: Int8Array[] = [];
  private readonly scales: number[] = [];

  constructor(readonly dim: number) {
    if (!Number.isInteger(dim) || dim < 1) throw new RangeError('dim must be a positive integer');
  }

  get size(): number {
    return this.rowsData.length;
  }

  add(v: Vec): number {
    if (v.length !== this.dim) throw new RangeError(`expected dim ${this.dim}, got ${v.length}`);
    const q = quantizeInt8(unitF32(v)); // normalize first, then quantize
    this.rowsData.push(q.data);
    this.scales.push(q.scale);
    return this.rowsData.length - 1;
  }

  /** Asymmetric search: the float query against int8 rows, rescaled per row. */
  topK(query: Vec, k: number): Hit[] {
    if (query.length !== this.dim) throw new RangeError(`expected dim ${this.dim}, got ${query.length}`);
    const q = unitF32(query);
    const best = new TopK(Math.min(k, this.size));
    for (let r = 0; r < this.rowsData.length; r++) {
      const row = this.rowsData[r]!;
      let s = 0;
      for (let i = 0; i < this.dim; i++) s += row[i]! * q[i]!;
      best.push({ index: r, score: s * this.scales[r]! });
    }
    return best.sorted();
  }

  bytes(): number {
    return this.size * (this.dim + 4); // 1 byte per value + a 4-byte scale per row
  }
}

/** Mean over queries of |truth ∩ approx| / |truth|. A query with empty truth counts as 1. */
export function recallAtK(truth: number[][], approx: number[][]): number {
  if (truth.length !== approx.length) throw new RangeError('truth and approx must have the same length');
  if (truth.length === 0) return 1;
  let sum = 0;
  truth.forEach((t, i) => {
    if (t.length === 0) { sum += 1; return; }
    const a = new Set(approx[i]);
    sum += t.filter((x) => a.has(x)).length / t.length;
  });
  return sum / truth.length;
}
