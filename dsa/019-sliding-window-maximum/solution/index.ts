function checkK(k: number): void {
  if (!Number.isInteger(k) || k < 1) throw new RangeError('k must be a positive integer');
}

// L1 + L2: dq holds indices whose values are strictly decreasing from head to tail.
// The head is always the max of the current window.
export function maxSlidingWindow(nums: number[], k: number): number[] {
  checkK(k);
  const n = nums.length;
  if (k > n) return [];
  const dq = new Int32Array(n);
  let head = 0;
  let tail = 0; // dq[head..tail) is the deque
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = nums[i]!;
    // Smaller values to the left of x can never be a max again.
    while (tail > head && nums[dq[tail - 1]!]! <= x) tail--;
    dq[tail++] = i;
    if (dq[head]! <= i - k) head++; // the head slid out of the window
    if (i >= k - 1) out.push(nums[dq[head]!]!);
  }
  return out;
}

// A deque of (sequence number, value) with a moving head.
// Compacts itself so memory stays proportional to its live size.
class MonoDeque {
  private seq: number[] = [];
  private val: number[] = [];
  private head = 0;

  constructor(private readonly keep: (older: number, newer: number) => boolean) {}

  get size(): number {
    return this.seq.length - this.head;
  }

  push(s: number, v: number): void {
    // Drop values from the tail that the new value makes useless.
    while (this.size > 0 && !this.keep(this.val[this.val.length - 1]!, v)) {
      this.seq.pop();
      this.val.pop();
    }
    this.seq.push(s);
    this.val.push(v);
  }

  expire(oldestAllowed: number): void {
    while (this.size > 0 && this.seq[this.head]! < oldestAllowed) this.head++;
    if (this.head > 64 && this.head * 2 > this.seq.length) {
      this.seq = this.seq.slice(this.head);
      this.val = this.val.slice(this.head);
      this.head = 0;
    }
  }

  front(): number | undefined {
    return this.size > 0 ? this.val[this.head] : undefined;
  }
}

// L3
export class SlidingWindowMax {
  private readonly k: number;
  private count = 0;
  private readonly dq = new MonoDeque((older, newer) => older > newer);

  constructor(k: number) {
    checkK(k);
    this.k = k;
  }

  push(x: number): number {
    this.dq.push(this.count, x);
    this.count++;
    this.dq.expire(this.count - this.k);
    return this.dq.front()!;
  }

  max(): number | undefined {
    return this.dq.front();
  }
}

// L3: a variable window with a max-deque and a min-deque.
export function longestSubarrayWithinLimit(nums: number[], limit: number): number {
  if (typeof limit !== 'number' || Number.isNaN(limit) || limit < 0) {
    throw new RangeError('limit must be a non-negative number');
  }
  const maxDq = new MonoDeque((older, newer) => older > newer);
  const minDq = new MonoDeque((older, newer) => older < newer);
  let left = 0;
  let best = 0;
  for (let right = 0; right < nums.length; right++) {
    const x = nums[right]!;
    maxDq.push(right, x);
    minDq.push(right, x);
    while (maxDq.front()! - minDq.front()! > limit) {
      left++;
      maxDq.expire(left);
      minDq.expire(left);
    }
    best = Math.max(best, right - left + 1);
  }
  return best;
}
