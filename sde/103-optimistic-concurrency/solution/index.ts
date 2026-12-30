// Reference solution: optimistic concurrency control over a versioned key-value store.

export interface Versioned<V> {
  value: V;
  version: number;
}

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
  maxRetries?: number; // default 5
  // L3
  backoff?: { baseMs: number; maxMs: number };
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

export interface UpdateResult<V> extends Versioned<V> {
  attempts: number;
}

export interface CasOp<V> {
  key: string;
  expectedVersion: number;
  value: V;
}

export interface Metrics {
  updates: number;
  conflicts: number;
  retries: number;
  failures: number;
}

export class VersionedStore<V> {
  private data = new Map<string, Versioned<V>>();
  private m: Metrics = { updates: 0, conflicts: 0, retries: 0, failures: 0 };

  get(key: string): Versioned<V> | undefined {
    const e = this.data.get(key);
    return e ? { value: e.value, version: e.version } : undefined;
  }

  /**
   * Writes only if the current version equals `expectedVersion`.
   * Version 0 means "the key must not exist yet". New keys start at version 1.
   */
  compareAndSet(key: string, expectedVersion: number, value: V): boolean {
    const current = this.data.get(key)?.version ?? 0;
    if (current !== expectedVersion) return false;
    this.data.set(key, { value, version: current + 1 });
    return true;
  }

  /** Unconditional write ("last writer wins"). Returns the new version. */
  set(key: string, value: V): number {
    const version = (this.data.get(key)?.version ?? 0) + 1;
    this.data.set(key, { value, version });
    return version;
  }

  // ---- L2 ----

  /** Read-modify-write with no version check. Loses updates under concurrency. */
  async unsafeUpdate(key: string, fn: (current: V | undefined) => V | Promise<V>): Promise<number> {
    const current = this.data.get(key)?.value;
    const next = await fn(current);
    return this.set(key, next);
  }

  /** Read-modify-write with CAS. Retries on conflict; throws ConflictError when out of retries. */
  async update(
    key: string,
    fn: (current: V | undefined) => V | Promise<V>,
    opts: UpdateOptions = {},
  ): Promise<UpdateResult<V>> {
    const maxRetries = opts.maxRetries ?? 5;
    if (!Number.isInteger(maxRetries) || maxRetries < 0) throw new RangeError('maxRetries must be an integer >= 0');

    for (let attempt = 1; ; attempt++) {
      const snap = this.data.get(key);
      const expected = snap?.version ?? 0;
      const next = await fn(snap?.value); // other updates can run while we wait here
      if (this.compareAndSet(key, expected, next)) {
        this.m.updates++;
        return { value: next, version: expected + 1, attempts: attempt };
      }
      this.m.conflicts++;
      if (attempt > maxRetries) {
        this.m.failures++;
        throw new ConflictError(key, attempt);
      }
      this.m.retries++;
      if (opts.backoff) {
        const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
        const random = opts.random ?? Math.random;
        await sleep(backoffDelay(attempt, opts.backoff, random));
      }
    }
  }

  // ---- L3 ----

  metrics(): Metrics {
    return { ...this.m };
  }

  /** All-or-nothing CAS across several keys. */
  compareAndSetMany(ops: CasOp<V>[]): boolean {
    const keys = new Set(ops.map((o) => o.key));
    if (keys.size !== ops.length) throw new RangeError('duplicate key in compareAndSetMany');
    // Validate everything first, then apply. No await in between, so nothing can interleave.
    for (const op of ops) {
      if ((this.data.get(op.key)?.version ?? 0) !== op.expectedVersion) return false;
    }
    for (const op of ops) this.data.set(op.key, { value: op.value, version: op.expectedVersion + 1 });
    return true;
  }
}

/** "Full jitter": random() * min(maxMs, baseMs * 2^(retry - 1)). */
export function backoffDelay(retry: number, backoff: { baseMs: number; maxMs: number }, random: () => number): number {
  const cap = Math.min(backoff.maxMs, backoff.baseMs * 2 ** (retry - 1));
  return random() * cap;
}
