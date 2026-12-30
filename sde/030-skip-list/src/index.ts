// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface SkipListOptions<K> {
  compare?: (a: K, b: K) => number; // default: < and >
  random?: () => number; // returns [0, 1); default Math.random. Tests inject a seeded one.
  maxLevel?: number; // default 32
  p?: number; // chance of promoting a node one level up, default 0.5
}

export class SkipList<K, V> {
  constructor(opts?: SkipListOptions<K>) {
    throw new Error('TODO: implement SkipList');
  }

  get size(): number {
    throw new Error('TODO');
  }

  get(key: K): V | undefined {
    throw new Error('TODO');
  }

  has(key: K): boolean {
    throw new Error('TODO');
  }

  set(key: K, value: V): void {
    throw new Error('TODO');
  }

  delete(key: K): boolean {
    throw new Error('TODO');
  }

  // L2
  [Symbol.iterator](): IterableIterator<[K, V]> {
    throw new Error('TODO');
  }

  keys(): K[] {
    throw new Error('TODO');
  }

  range(from: K, to: K): Array<[K, V]> {
    throw new Error('TODO');
  }

  // L3
  rank(key: K): number {
    throw new Error('TODO');
  }

  at(index: number): [K, V] | undefined {
    throw new Error('TODO');
  }
}
