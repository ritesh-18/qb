// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface BloomOptions {
  bits: number; // m: number of bits
  hashes: number; // k: number of hash functions
}

export class BloomFilter {
  constructor(opts: BloomOptions) {
    throw new Error('TODO: implement BloomFilter');
  }

  get bitCount(): number {
    throw new Error('TODO');
  }

  get hashCount(): number {
    throw new Error('TODO');
  }

  /** Number of add() calls so far. */
  get count(): number {
    throw new Error('TODO');
  }

  add(item: string): void {
    throw new Error('TODO');
  }

  mightContain(item: string): boolean {
    throw new Error('TODO');
  }

  // L2
  static optimalParams(n: number, p: number): BloomOptions {
    throw new Error('TODO');
  }

  static forCapacity(n: number, p: number): BloomFilter {
    throw new Error('TODO');
  }

  expectedFalsePositiveRate(): number {
    throw new Error('TODO');
  }

  fillRatio(): number {
    throw new Error('TODO');
  }

  // L3
  union(other: BloomFilter): BloomFilter {
    throw new Error('TODO');
  }
}

// L2
export function measureFalsePositiveRate(filter: { mightContain(item: string): boolean }, probes: string[]): number {
  throw new Error('TODO');
}

// L3
export class CountingBloomFilter {
  constructor(opts: BloomOptions) {
    throw new Error('TODO: implement CountingBloomFilter');
  }

  add(item: string): void {
    throw new Error('TODO');
  }

  mightContain(item: string): boolean {
    throw new Error('TODO');
  }

  remove(item: string): boolean {
    throw new Error('TODO');
  }
}
