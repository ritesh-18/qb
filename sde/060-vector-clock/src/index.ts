// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type VClock = Record<string, number>;
export type Ordering = 'before' | 'after' | 'equal' | 'concurrent';

// ---------- L1 ----------

export function increment(clock: VClock, node: string): VClock {
  throw new Error('TODO');
}

export function merge(a: VClock, b: VClock): VClock {
  throw new Error('TODO');
}

export function compare(a: VClock, b: VClock): Ordering {
  throw new Error('TODO');
}

// ---------- L2 ----------

export interface Version<V> {
  value: V;
  clock: VClock;
}

export class Replica<V> {
  constructor(readonly id: string) {
    throw new Error('TODO: implement Replica');
  }

  put(key: string, value: V, context: VClock = {}): VClock {
    throw new Error('TODO');
  }

  get(key: string): { values: V[]; context: VClock } | undefined {
    throw new Error('TODO');
  }

  versions(key: string): Version<V>[] {
    throw new Error('TODO');
  }

  keys(): string[] {
    throw new Error('TODO');
  }

  sync(other: Replica<V>): void {
    throw new Error('TODO');
  }

  // L3
  resolve(key: string, resolver: (values: V[]) => V): VClock {
    throw new Error('TODO');
  }
}

// ---------- L3 ----------

export function prune(clock: VClock, lastUpdated: Record<string, number>, maxEntries: number): VClock {
  throw new Error('TODO');
}
