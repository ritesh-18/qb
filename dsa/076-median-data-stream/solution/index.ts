// Reference solution for 076 · Find Median from Data Stream.

// Binary heap of numbers. `before(a, b)` is true when a belongs nearer the top.
class Heap {
  private readonly a: number[] = [];

  constructor(private readonly before: (a: number, b: number) => boolean) {}

  get size(): number {
    return this.a.length;
  }

  peek(): number {
    return this.a[0]!;
  }

  push(x: number): void {
    const a = this.a;
    a.push(x);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.before(x, a[p]!)) break;
      a[i] = a[p]!;
      i = p;
    }
    a[i] = x;
  }

  pop(): number {
    const a = this.a;
    const top = a[0]!;
    const last = a.pop()!;
    const n = a.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        const c = r < n && this.before(a[r]!, a[l]!) ? r : l;
        if (!this.before(a[c]!, last)) break;
        a[i] = a[c]!;
        i = c;
      }
      a[i] = last;
    }
    return top;
  }
}

const maxFirst = (a: number, b: number) => a > b;
const minFirst = (a: number, b: number) => a < b;

// `low` is a max-heap of the smaller half, `high` a min-heap of the larger half.
// Invariant: low.size === high.size or low.size === high.size + 1.
export class MedianFinder {
  private readonly low = new Heap(maxFirst);
  private readonly high = new Heap(minFirst);

  get size(): number {
    return this.low.size + this.high.size;
  }

  addNum(num: number): void {
    if (this.low.size === 0 || num <= this.low.peek()) this.low.push(num);
    else this.high.push(num);
    if (this.low.size > this.high.size + 1) this.high.push(this.low.pop());
    else if (this.high.size > this.low.size) this.low.push(this.high.pop());
  }

  findMedian(): number {
    if (this.size === 0) throw new RangeError('no numbers added yet');
    if (this.low.size > this.high.size) return this.low.peek();
    return (this.low.peek() + this.high.peek()) / 2;
  }
}

// L3: the same two heaps, with lazy deletion. The heaps hold *indexes* into nums,
// ordered by (value, index), so every entry is unique even when values repeat.
// An index that leaves the window goes into `dead`; it stays inside its heap until
// it reaches the top, and is thrown away then. `lowSize` and `highSize` count live entries.
export function medianSlidingWindow(nums: number[], k: number): number[] {
  if (!Number.isInteger(k) || k < 1 || k > nums.length) {
    throw new RangeError(`k must be an integer from 1 to ${nums.length}`);
  }
  const less = (i: number, j: number) => nums[i]! < nums[j]! || (nums[i] === nums[j] && i < j);
  const low = new Heap((i, j) => less(j, i)); // max-heap of the smaller half
  const high = new Heap(less); // min-heap of the larger half
  const dead = new Set<number>();
  let lowSize = 0;
  let highSize = 0;

  // Pop dead entries off the top so that peek() is always live.
  const prune = (h: Heap) => {
    while (h.size > 0 && dead.has(h.peek())) dead.delete(h.pop());
  };

  const rebalance = () => {
    if (lowSize > highSize + 1) {
      high.push(low.pop());
      lowSize--;
      highSize++;
      prune(low);
    } else if (highSize > lowSize) {
      low.push(high.pop());
      highSize--;
      lowSize++;
      prune(high);
    }
  };

  const add = (i: number) => {
    if (lowSize === 0 || less(i, low.peek())) {
      low.push(i);
      lowSize++;
    } else {
      high.push(i);
      highSize++;
    }
    rebalance();
  };

  const remove = (i: number) => {
    dead.add(i);
    // Entries are unique, so i is in `low` exactly when it is <= low's top.
    if (!less(low.peek(), i)) {
      lowSize--;
      prune(low);
    } else {
      highSize--;
      prune(high);
    }
    rebalance();
  };

  const median = () =>
    k % 2 === 1 ? nums[low.peek()]! : (nums[low.peek()]! + nums[high.peek()]!) / 2;

  const out: number[] = [];
  for (let i = 0; i < k; i++) add(i);
  out.push(median());
  for (let i = k; i < nums.length; i++) {
    add(i);
    remove(i - k);
    out.push(median());
  }
  return out;
}
