// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface ItemCount {
  item: string;
  count: number;
}

export class HeavyHitters {
  add(item: string, count?: number): void {
    throw new Error('TODO');
  }

  count(item: string): number {
    throw new Error('TODO');
  }

  topK(k: number): ItemCount[] {
    throw new Error('TODO');
  }
}

// L2
export class CountMinSketch {
  readonly width: number = 0;
  readonly depth: number = 0;

  constructor(opts: { width: number; depth: number }) {
    throw new Error('TODO: implement CountMinSketch');
  }

  static fromError(epsilon: number, delta: number): CountMinSketch {
    throw new Error('TODO');
  }

  get totalCount(): number {
    throw new Error('TODO');
  }

  add(item: string, count?: number): void {
    throw new Error('TODO');
  }

  estimate(item: string): number {
    throw new Error('TODO');
  }

  merge(other: CountMinSketch): void {
    throw new Error('TODO');
  }
}

// L3
export class SlidingTopK {
  constructor(opts: { windowMs: number; now?: () => number }) {
    throw new Error('TODO: implement SlidingTopK');
  }

  add(item: string, count?: number): void {
    throw new Error('TODO');
  }

  count(item: string): number {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }

  topK(k: number): ItemCount[] {
    throw new Error('TODO');
  }
}
