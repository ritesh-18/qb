function checkK(k: number): void {
  if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
}

// Leftmost longest window with at most k zeros, as [start, length].
function bestWindow(nums: number[], k: number): [number, number] {
  let left = 0;
  let zeros = 0;
  let bestStart = 0;
  let bestLen = 0;
  for (let right = 0; right < nums.length; right++) {
    if (nums[right] === 0) zeros++;
    while (zeros > k) {
      if (nums[left] === 0) zeros--;
      left++;
    }
    if (right - left + 1 > bestLen) {
      bestLen = right - left + 1;
      bestStart = left;
    }
  }
  return [bestStart, bestLen];
}

// L1 + L2
export function longestOnes(nums: number[], k: number): number {
  checkK(k);
  return bestWindow(nums, k)[1];
}

// L3
export function bestFlips(nums: number[], k: number): number[] {
  checkK(k);
  const [start, len] = bestWindow(nums, k);
  const flips: number[] = [];
  for (let i = start; i < start + len; i++) if (nums[i] === 0) flips.push(i);
  return flips;
}

// L3: remember only the positions of the most recent zeros (at most k + 1),
// in a ring buffer, so memory is O(k) for an endless stream.
export class OnesStream {
  private readonly k: number;
  private readonly zeros: Float64Array; // positions can exceed 2^31 on a long stream
  private zHead = 0;
  private zCount = 0;
  private count = 0; // bits seen so far
  private left = 0; // start of the current window
  private best = 0;

  constructor(k: number) {
    checkK(k);
    this.k = k;
    this.zeros = new Float64Array(k + 1);
  }

  push(bit: number): number {
    if (bit !== 0 && bit !== 1) throw new RangeError('bit must be 0 or 1');
    const pos = this.count++;
    if (bit === 0) {
      const cap = this.k + 1;
      this.zeros[(this.zHead + this.zCount) % cap] = pos;
      this.zCount++;
      if (this.zCount > this.k) {
        // Too many zeros: the window must start after the oldest one.
        this.left = this.zeros[this.zHead]! + 1;
        this.zHead = (this.zHead + 1) % cap;
        this.zCount--;
      }
    }
    const len = pos - this.left + 1;
    if (len > this.best) this.best = len;
    return this.best;
  }
}
