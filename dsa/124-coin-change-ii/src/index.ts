// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export const MOD = 1_000_000_007;

// L1: number of combinations (order doesn't matter), exact.
export function change(amount: number, coins: number[]): number {
  throw new Error('TODO');
}

// L2: same count modulo MOD, amount up to 100,000, O(amount) memory.
export function changeMod(amount: number, coins: number[]): number {
  throw new Error('TODO');
}

// L3: each coin type i may be used at most counts[i] times. Modulo MOD.
export function changeBounded(amount: number, coins: number[], counts: number[]): number {
  throw new Error('TODO');
}

// L3: order matters (1+2 and 2+1 are different). Modulo MOD.
export function countOrdered(amount: number, coins: number[]): number {
  throw new Error('TODO');
}
