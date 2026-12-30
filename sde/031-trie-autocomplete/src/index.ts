// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export class Autocomplete {
  get size(): number {
    throw new Error('TODO');
  }

  insert(word: string, weight = 1): void {
    throw new Error('TODO');
  }

  has(word: string): boolean {
    throw new Error('TODO');
  }

  startsWith(prefix: string): string[] {
    throw new Error('TODO');
  }

  // L2
  frequency(word: string): number {
    throw new Error('TODO');
  }

  suggest(prefix: string, k: number): string[] {
    throw new Error('TODO');
  }

  // L3
  delete(word: string): boolean {
    throw new Error('TODO');
  }

  nodeCount(): number {
    throw new Error('TODO');
  }

  fuzzySuggest(prefix: string, k: number): string[] {
    throw new Error('TODO');
  }
}
