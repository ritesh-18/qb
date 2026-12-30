// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// L1: every subset (the power set) of distinct numbers.
// Throws RangeError if nums contains a duplicate value.
export function subsets(nums: number[]): number[][] {
  throw new Error('TODO');
}

// L2: the same subsets, produced lazily one at a time with O(n) extra memory.
// Each yielded array must be a fresh copy.
export function* subsetsLazy(nums: number[]): Generator<number[], void, undefined> {
  throw new Error('TODO');
}

// L3: every subset whose sum equals target. Values may be negative.
export function subsetsWithSum(nums: number[], target: number): number[][] {
  throw new Error('TODO');
}
