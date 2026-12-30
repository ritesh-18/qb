// Reference solution for 072 · Last Stone Weight.

function checkStones(stones: number[]): void {
  for (const s of stones) {
    if (!Number.isInteger(s) || s < 1) throw new RangeError(`invalid stone weight: ${s}`);
  }
}

// Array-backed binary max-heap of numbers.
class MaxHeap {
  private readonly a: number[];

  // Builds the heap in O(n) with bottom-up heapify.
  constructor(values: number[]) {
    this.a = [...values];
    for (let i = (this.a.length >> 1) - 1; i >= 0; i--) this.down(i);
  }

  get size(): number {
    return this.a.length;
  }

  push(x: number): void {
    const a = this.a;
    a.push(x);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p]! >= x) break;
      a[i] = a[p]!;
      i = p;
    }
    a[i] = x;
  }

  pop(): number {
    const a = this.a;
    const top = a[0]!;
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      this.down(0);
    }
    return top;
  }

  private down(i: number): void {
    const a = this.a;
    const n = a.length;
    const x = a[i]!;
    for (;;) {
      const l = 2 * i + 1;
      if (l >= n) break;
      const r = l + 1;
      const c = r < n && a[r]! > a[l]! ? r : l;
      if (a[c]! <= x) break;
      a[i] = a[c]!;
      i = c;
    }
    a[i] = x;
  }
}

export function lastStoneWeight(stones: number[]): number {
  checkStones(stones);
  const heap = new MaxHeap(stones);
  while (heap.size > 1) {
    const y = heap.pop();
    const x = heap.pop();
    if (y !== x) heap.push(y - x);
  }
  return heap.size === 1 ? heap.pop() : 0;
}

// L3: every final weight is |sum(A) - sum(B)| for some split of the stones into
// two groups, and every split is reachable. So find the subset sum closest to total / 2.
export function lastStoneWeightII(stones: number[]): number {
  checkStones(stones);
  const total = stones.reduce((a, b) => a + b, 0);
  const half = Math.floor(total / 2);
  const reachable = new Uint8Array(half + 1);
  reachable[0] = 1;
  for (const s of stones) {
    // Go downwards so each stone is used at most once (0/1 knapsack).
    for (let sum = half; sum >= s; sum--) {
      if (reachable[sum - s]) reachable[sum] = 1;
    }
  }
  for (let sum = half; sum >= 0; sum--) {
    if (reachable[sum]) return total - 2 * sum;
  }
  return total; // unreachable: sum 0 is always reachable
}
