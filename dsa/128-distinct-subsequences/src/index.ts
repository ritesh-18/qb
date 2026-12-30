// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export const MOD = 1_000_000_007;

// L1: how many ways t appears as a subsequence of s (exact, small inputs).
export function numDistinct(s: string, t: string): number {
  throw new Error('TODO');
}

// L2: same count modulo MOD, |s| up to 20,000 and |t| up to 1,000, O(|t|) memory.
export function numDistinctMod(s: string, t: string): number {
  throw new Error('TODO');
}

// L3: s arrives in chunks; count() can be called at any time. Modulo MOD.
export class SubsequenceCounter {
  constructor(t: string) {
    throw new Error('TODO');
  }

  push(chunk: string): void {
    throw new Error('TODO');
  }

  count(): number {
    throw new Error('TODO');
  }
}

// L3: number of different non-empty subsequences of s, modulo MOD.
export function countDistinctSubsequences(s: string): number {
  throw new Error('TODO');
}
