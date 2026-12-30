function checkRange(n: number, left: number, right: number): void {
  if (!Number.isInteger(left) || !Number.isInteger(right) || left < 0 || right >= n || left > right) {
    throw new RangeError(`invalid range [${left}, ${right}] for length ${n}`);
  }
}

/**
 * Iterative (bottom-up) segment tree for point update + range sum.
 * Leaves live at tree[n .. 2n-1]; tree[i] = tree[2i] + tree[2i+1].
 */
export class NumArray {
  private readonly n: number;
  private readonly tree: Float64Array;

  constructor(nums: number[]) {
    this.n = nums.length;
    this.tree = new Float64Array(2 * this.n);
    for (let i = 0; i < this.n; i++) this.tree[this.n + i] = nums[i]!;
    for (let i = this.n - 1; i >= 1; i--) this.tree[i] = this.tree[2 * i]! + this.tree[2 * i + 1]!;
  }

  get length(): number {
    return this.n;
  }

  update(index: number, val: number): void {
    checkRange(this.n, index, index);
    let i = index + this.n;
    this.tree[i] = val;
    for (i >>= 1; i >= 1; i >>= 1) this.tree[i] = this.tree[2 * i]! + this.tree[2 * i + 1]!;
  }

  sumRange(left: number, right: number): number {
    checkRange(this.n, left, right);
    let sum = 0;
    // Half-open [l, r): climb both ends, adding nodes that stick out of the parent's range.
    for (let l = left + this.n, r = right + this.n + 1; l < r; l >>= 1, r >>= 1) {
      if (l & 1) sum += this.tree[l++]!;
      if (r & 1) sum += this.tree[--r]!;
    }
    return sum;
  }
}

// L3
/** Recursive segment tree with lazy propagation: range add + range sum. */
export class RangeAddSum {
  private readonly n: number;
  private readonly sum: Float64Array;
  private readonly lazy: Float64Array; // pending add for every element under this node

  constructor(nums: number[]) {
    this.n = nums.length;
    this.sum = new Float64Array(4 * Math.max(1, this.n));
    this.lazy = new Float64Array(4 * Math.max(1, this.n));
    if (this.n > 0) this.build(nums, 1, 0, this.n - 1);
  }

  addRange(left: number, right: number, delta: number): void {
    checkRange(this.n, left, right);
    this.add(1, 0, this.n - 1, left, right, delta);
  }

  sumRange(left: number, right: number): number {
    checkRange(this.n, left, right);
    return this.query(1, 0, this.n - 1, left, right);
  }

  get(index: number): number {
    return this.sumRange(index, index);
  }

  private build(nums: number[], node: number, lo: number, hi: number): void {
    if (lo === hi) {
      this.sum[node] = nums[lo]!;
      return;
    }
    const mid = (lo + hi) >> 1;
    this.build(nums, 2 * node, lo, mid);
    this.build(nums, 2 * node + 1, mid + 1, hi);
    this.sum[node] = this.sum[2 * node]! + this.sum[2 * node + 1]!;
  }

  private apply(node: number, lo: number, hi: number, delta: number): void {
    this.sum[node] = this.sum[node]! + delta * (hi - lo + 1);
    this.lazy[node] = this.lazy[node]! + delta;
  }

  private push(node: number, lo: number, hi: number): void {
    const d = this.lazy[node]!;
    if (d !== 0) {
      const mid = (lo + hi) >> 1;
      this.apply(2 * node, lo, mid, d);
      this.apply(2 * node + 1, mid + 1, hi, d);
      this.lazy[node] = 0;
    }
  }

  private add(node: number, lo: number, hi: number, l: number, r: number, delta: number): void {
    if (r < lo || hi < l) return;
    if (l <= lo && hi <= r) {
      this.apply(node, lo, hi, delta); // fully covered: stop here, remember the add
      return;
    }
    this.push(node, lo, hi);
    const mid = (lo + hi) >> 1;
    this.add(2 * node, lo, mid, l, r, delta);
    this.add(2 * node + 1, mid + 1, hi, l, r, delta);
    this.sum[node] = this.sum[2 * node]! + this.sum[2 * node + 1]!;
  }

  private query(node: number, lo: number, hi: number, l: number, r: number): number {
    if (r < lo || hi < l) return 0;
    if (l <= lo && hi <= r) return this.sum[node]!;
    this.push(node, lo, hi);
    const mid = (lo + hi) >> 1;
    return this.query(2 * node, lo, mid, l, r) + this.query(2 * node + 1, mid + 1, hi, l, r);
  }
}
