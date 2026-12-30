// Reference solution for 071 · Kth Largest Element in a Stream.

function checkK(k: number): void {
  if (!Number.isInteger(k) || k < 1) throw new RangeError('k must be a positive integer');
}

// A plain array-backed binary min-heap of numbers.
class MinHeap {
  private a: number[] = [];

  get size(): number {
    return this.a.length;
  }

  peek(): number | undefined {
    return this.a[0];
  }

  push(x: number): void {
    const a = this.a;
    a.push(x);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p]! <= x) break;
      a[i] = a[p]!;
      i = p;
    }
    a[i] = x;
  }

  // Replace the smallest value with x and restore the heap. O(log n).
  replaceTop(x: number): void {
    const a = this.a;
    const n = a.length;
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      if (l >= n) break;
      const r = l + 1;
      const c = r < n && a[r]! < a[l]! ? r : l;
      if (a[c]! >= x) break;
      a[i] = a[c]!;
      i = c;
    }
    a[i] = x;
  }
}

export class KthLargest {
  // Holds the k largest values seen so far. Its top is the k-th largest.
  private readonly heap = new MinHeap();

  constructor(private readonly k: number, nums: number[] = []) {
    checkK(k);
    for (const n of nums) this.add(n);
  }

  add(val: number): number | undefined {
    if (this.heap.size < this.k) this.heap.push(val);
    else if (val > this.heap.peek()!) this.heap.replaceTop(val);
    // Otherwise val is too small to ever matter again: drop it.
    return this.heap.size === this.k ? this.heap.peek() : undefined;
  }
}

// L3: removals mean a dropped value can come back into the top k,
// so we keep every value in a sorted array and use binary search.
export class KthLargestWithRemove {
  private readonly sorted: number[] = []; // ascending

  constructor(private readonly k: number, nums: number[] = []) {
    checkK(k);
    for (const n of nums) this.add(n);
  }

  get size(): number {
    return this.sorted.length;
  }

  // First index whose value is >= val.
  private lowerBound(val: number): number {
    let lo = 0;
    let hi = this.sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.sorted[mid]! < val) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  add(val: number): void {
    this.sorted.splice(this.lowerBound(val), 0, val);
  }

  remove(val: number): boolean {
    const i = this.lowerBound(val);
    if (i === this.sorted.length || this.sorted[i] !== val) return false;
    this.sorted.splice(i, 1);
    return true;
  }

  kth(): number | undefined {
    const n = this.sorted.length;
    return n < this.k ? undefined : this.sorted[n - this.k];
  }
}
