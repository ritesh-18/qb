// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** L1 (L2: must scale to 200k). Highest count first; ties -> smaller value first. */
export function topKFrequent(nums: number[], k: number): number[] {
  throw new Error('TODO');
}

/** L3: highest count first; ties -> alphabetical (plain `<`). */
export function topKFrequentWords(words: string[], k: number): string[] {
  throw new Error('TODO');
}

/** L3: live counts with top-k queries. */
export class FrequencyTracker {
  add(item: string): void {
    throw new Error('TODO');
  }

  remove(item: string): boolean {
    throw new Error('TODO');
  }

  count(item: string): number {
    throw new Error('TODO');
  }

  top(k: number): string[] {
    throw new Error('TODO');
  }
}
