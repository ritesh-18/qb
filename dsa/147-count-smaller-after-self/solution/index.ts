/** Fenwick tree (binary indexed tree) over positions 1..n: point add, prefix sum. */
class Fenwick {
  private readonly tree: Int32Array;
  constructor(private readonly n: number) {
    this.tree = new Int32Array(n + 1);
  }
  add(i: number, delta: number): void {
    for (; i <= this.n; i += i & -i) this.tree[i]! += delta;
  }
  /** Sum of positions 1..i. */
  prefix(i: number): number {
    let s = 0;
    for (; i > 0; i -= i & -i) s += this.tree[i]!;
    return s;
  }
}

/** Sorted distinct values, so a value's rank is its index + 1. */
function sortedUnique(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const out: number[] = [];
  for (const v of sorted) if (out.length === 0 || out[out.length - 1] !== v) out.push(v);
  return out;
}

/** Number of elements in `sorted` that are strictly less than x (binary search). */
function countLess(sorted: number[], x: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]! < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function countSmaller(nums: number[]): number[] {
  const values = sortedUnique(nums);
  const rank = new Map<number, number>();
  values.forEach((v, i) => rank.set(v, i + 1));
  const bit = new Fenwick(values.length);
  const out = new Array<number>(nums.length).fill(0);
  // Walk right to left: the tree holds exactly the elements to the right of i.
  for (let i = nums.length - 1; i >= 0; i--) {
    const r = rank.get(nums[i]!)!;
    out[i] = bit.prefix(r - 1); // strictly smaller
    bit.add(r, 1);
  }
  return out;
}

// L3
export function reversePairs(nums: number[]): number {
  const values = sortedUnique(nums);
  const bit = new Fenwick(values.length);
  let count = 0;
  let seen = 0;
  // Walk left to right: count earlier elements x with x > 2 * nums[j].
  for (const v of nums) {
    const notGreater = bit.prefix(countAtMost(values, 2 * v)); // earlier elements <= 2v
    count += seen - notGreater;
    bit.add(countLess(values, v) + 1, 1); // rank of v
    seen++;
  }
  return count;
}

/** Number of elements in `sorted` that are <= x. Equals the rank of the largest value <= x. */
function countAtMost(sorted: number[], x: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]! <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
