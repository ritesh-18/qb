// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface Versioned<V> {
  value: V;
  version: number;
}

// L2
export class ConflictError extends Error {
  readonly key: string;
  readonly attempts: number;
  constructor(key: string, attempts: number) {
    super(`conflict on "${key}" after ${attempts} attempts`);
    this.name = 'ConflictError';
    this.key = key;
    this.attempts = attempts;
  }
}

export interface UpdateOptions {
  maxRetries?: number; // L2, default 5
  backoff?: { baseMs: number; maxMs: number }; // L3
  sleep?: (ms: number) => Promise<void>; // L3
  random?: () => number; // L3
}

export interface UpdateResult<V> extends Versioned<V> {
  attempts: number;
}

// L3
export interface CasOp<V> {
  key: string;
  expectedVersion: number;
  value: V;
}

// L3
export interface Metrics {
  updates: number;
  conflicts: number;
  retries: number;
  failures: number;
}

export class VersionedStore<V> {
  // L1
  get(key: string): Versioned<V> | undefined {
    throw new Error('TODO');
  }

  compareAndSet(key: string, expectedVersion: number, value: V): boolean {
    throw new Error('TODO');
  }

  set(key: string, value: V): number {
    throw new Error('TODO');
  }

  // L2
  async unsafeUpdate(key: string, fn: (current: V | undefined) => V | Promise<V>): Promise<number> {
    throw new Error('TODO');
  }

  async update(
    key: string,
    fn: (current: V | undefined) => V | Promise<V>,
    opts: UpdateOptions = {},
  ): Promise<UpdateResult<V>> {
    throw new Error('TODO');
  }

  // L3
  metrics(): Metrics {
    throw new Error('TODO');
  }

  compareAndSetMany(ops: CasOp<V>[]): boolean {
    throw new Error('TODO');
  }
}

// L3
export function backoffDelay(retry: number, backoff: { baseMs: number; maxMs: number }, random: () => number): number {
  throw new Error('TODO');
}
