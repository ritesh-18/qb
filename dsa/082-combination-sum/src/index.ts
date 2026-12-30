// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** L3 answers are returned modulo this number. */
export const MOD = 1_000_000_007;

// L1: every combination of candidates (each may be reused any number of times) that sums
// to target. Throws RangeError for a non-positive, non-integer or repeated candidate, or a
// negative / non-integer target.
// L2: each combination non-decreasing, the list in lexicographic order, at most `limit`
// results (the smallest ones), and no time wasted in branches that can't reach the target.
// Throws RangeError if limit is negative or not an integer (Infinity is allowed).
export function combinationSum(candidates: number[], target: number, limit = Infinity): number[][] {
  throw new Error('TODO');
}

// L3: the number of ORDERED sequences of nums (reuse allowed) that sum to target, modulo MOD.
export function combinationSum4(nums: number[], target: number): number {
  throw new Error('TODO');
}
