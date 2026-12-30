// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface LeakyBucketOptions {
  leakPerTick: number;
  maxQueue?: number; // L2
}

export interface SubmitOptions {
  priority?: number; // L3, higher goes first, default 0
  client?: string; // L3, default ''
}

export interface LeakyStats {
  accepted: number;
  rejected: number;
  released: number;
}

export class LeakyBucket<T> {
  constructor(options: LeakyBucketOptions) {
    throw new Error('TODO: implement LeakyBucket');
  }

  get size(): number {
    throw new Error('TODO');
  }

  // L1 (opts is L3)
  submit(item: T, opts?: SubmitOptions): boolean {
    throw new Error('TODO');
  }

  tick(): T[] {
    throw new Error('TODO');
  }

  // L2
  stats(): LeakyStats {
    throw new Error('TODO');
  }
}
