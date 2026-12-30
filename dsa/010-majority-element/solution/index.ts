export function boyerMooreCandidate(nums: number[]): number | null {
  let candidate: number | null = null;
  let count = 0;
  for (const x of nums) {
    if (count === 0) {
      candidate = x;
      count = 1;
    } else if (x === candidate) count++;
    else count--;
  }
  return candidate;
}

export function majorityElement(nums: number[]): number | null {
  const candidate = boyerMooreCandidate(nums);
  if (candidate === null) return null;
  // Second pass: the candidate is only guaranteed correct IF a majority exists.
  let count = 0;
  for (const x of nums) if (x === candidate) count++;
  return count * 2 > nums.length ? candidate : null;
}

/**
 * Misra-Gries: keep up to k-1 candidates with counters. When a new value finds no free slot,
 * decrement every counter (this "cancels" k distinct values at once) and drop counters at zero.
 */
export function majorityElementsK(nums: number[], k: number): number[] {
  if (!Number.isInteger(k) || k < 2) throw new RangeError(`k must be an integer >= 2, got ${k}`);
  const counters = new Map<number, number>();
  for (const x of nums) {
    const c = counters.get(x);
    if (c !== undefined) counters.set(x, c + 1);
    else if (counters.size < k - 1) counters.set(x, 1);
    else {
      for (const [y, cy] of counters) {
        if (cy === 1) counters.delete(y);
        else counters.set(y, cy - 1);
      }
    }
  }

  // Verify: the survivors are only candidates.
  const actual = new Map<number, number>();
  for (const y of counters.keys()) actual.set(y, 0);
  for (const x of nums) {
    const c = actual.get(x);
    if (c !== undefined) actual.set(x, c + 1);
  }
  return [...actual]
    .filter(([, c]) => c * k > nums.length)
    .map(([y]) => y)
    .sort((a, b) => a - b);
}
