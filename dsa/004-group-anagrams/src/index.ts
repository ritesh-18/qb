// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** L1: groups in order of first appearance; words keep input order. */
export function groupAnagrams(words: string[]): string[][] {
  throw new Error('TODO');
}

/** L2: 26 letter counts joined by ','. */
export function anagramKey(word: string): string {
  throw new Error('TODO');
}

/** L3: a live index of words grouped by anagram class. */
export class AnagramIndex {
  add(word: string): void {
    throw new Error('TODO');
  }

  remove(word: string): boolean {
    throw new Error('TODO');
  }

  anagramsOf(word: string): string[] {
    throw new Error('TODO');
  }

  get groupCount(): number {
    throw new Error('TODO');
  }
}
