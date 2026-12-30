// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** L1 (and L2: must be O(n)). Indices [i, j] with i < j, or null. */
export function twoSum(nums: number[], target: number): [number, number] | null {
  throw new Error('TODO');
}

/** L2: input is sorted ascending. O(1) extra space. */
export function twoSumSorted(sorted: number[], target: number): [number, number] | null {
  throw new Error('TODO');
}

/** L3: every distinct value pair [a, b] with a <= b, sorted by a. */
export function twoSumAllPairs(nums: number[], target: number): [number, number][] {
  throw new Error('TODO');
}

/** L3: numbers arrive one at a time. */
export class TwoSumStream {
  add(n: number): void {
    throw new Error('TODO');
  }

  find(target: number): boolean {
    throw new Error('TODO');
  }
}
