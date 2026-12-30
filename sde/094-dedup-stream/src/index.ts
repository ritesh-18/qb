// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// ---------- L1: exact dedupe ----------

export class ExactDeduper {
  /** true the first time an id is seen, false afterwards. */
  accept(id: string): boolean {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }
}

/** Keeps the first item for each key, in input order. */
export function dedupe<T>(items: Iterable<T>, keyOf: (item: T) => string): T[] {
  throw new Error('TODO');
}

// ---------- L2: time window with a memory bound ----------

export interface WindowDeduperOptions {
  windowMs: number;
  maxKeys: number;
  now: () => number;
}

export class WindowDeduper {
  constructor(opts: WindowDeduperOptions) {
    throw new Error('TODO');
  }

  accept(id: string): boolean {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }

  get forcedEvictions(): number {
    throw new Error('TODO');
  }
}

// ---------- L3: Bloom filters with rotating windows ----------

export class BloomFilter {
  readonly bits: number;
  readonly hashes: number;

  constructor(bits: number, hashes: number) {
    throw new Error('TODO');
  }

  static optimal(expectedItems: number, falsePositiveRate: number): { bits: number; hashes: number } {
    throw new Error('TODO');
  }

  add(key: string): void {
    throw new Error('TODO');
  }

  has(key: string): boolean {
    throw new Error('TODO');
  }
}

export interface RotatingBloomOptions {
  windowMs: number;
  expectedPerWindow: number;
  falsePositiveRate: number;
  now: () => number;
}

export class RotatingBloomDeduper {
  constructor(opts: RotatingBloomOptions) {
    throw new Error('TODO');
  }

  accept(id: string): boolean {
    throw new Error('TODO');
  }

  memoryBits(): number {
    throw new Error('TODO');
  }
}
