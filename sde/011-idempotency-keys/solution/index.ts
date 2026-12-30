import { createHash } from 'node:crypto';

export class IdempotencyConflictError extends Error {
  override name = 'IdempotencyConflictError';
}

/** An error with an HTTP-like status code, so the cache policy can tell 4xx from 5xx. */
export class HttpError extends Error {
  override name = 'HttpError';
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface IdempotencyOptions {
  now?: () => number;
  ttlMs?: number; // L3
  shouldCacheError?: (error: unknown) => boolean; // L3
}

/** JSON with object keys sorted at every level, so {a,b} and {b,a} give the same text. */
function stableStringify(v: unknown): string {
  if (v === undefined) return 'undefined';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map((x) => (x === undefined ? 'null' : stableStringify(x))).join(',')}]`;
  const obj = v as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

export function fingerprint(request: unknown): string {
  return createHash('sha256').update(stableStringify(request)).digest('hex');
}

/** Cache client errors (4xx: retrying won't help), not server errors (5xx: retrying might). */
export function defaultShouldCacheError(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500;
}

type State = 'pending' | 'succeeded' | 'failed';

interface IdemRecord<R> {
  fingerprint: string;
  state: State;
  promise: Promise<R>;
  completedAt: number;
}

export class IdempotencyStore<R> {
  private readonly records = new Map<string, IdemRecord<R>>();
  private readonly now: () => number;
  private readonly ttlMs: number;
  private readonly shouldCacheError: (error: unknown) => boolean;

  constructor(options: IdempotencyOptions = {}) {
    if (options.ttlMs !== undefined && !(options.ttlMs > 0)) throw new RangeError('ttlMs must be > 0');
    this.now = options.now ?? Date.now;
    this.ttlMs = options.ttlMs ?? Infinity;
    this.shouldCacheError = options.shouldCacheError ?? defaultShouldCacheError;
  }

  get size(): number {
    return this.records.size;
  }

  execute(key: string, fn: () => Promise<R>, request?: unknown): Promise<R> {
    const fp = fingerprint(request);
    const existing = this.live(key);
    if (existing) {
      if (existing.fingerprint !== fp) {
        return Promise.reject(new IdempotencyConflictError(`key ${key} was already used with a different request`));
      }
      return existing.promise; // pending: wait for the first call. Done: replay its outcome.
    }

    const record = { fingerprint: fp, state: 'pending', completedAt: 0 } as IdemRecord<R>;
    this.records.set(key, record); // claim the key before running anything
    record.promise = (async () => fn())().then(
      (value) => {
        record.state = 'succeeded';
        record.completedAt = this.now();
        return value;
      },
      (error: unknown) => {
        if (this.shouldCacheError(error)) {
          record.state = 'failed';
          record.completedAt = this.now();
        } else if (this.records.get(key) === record) {
          this.records.delete(key); // let the client retry with the same key
        }
        throw error;
      },
    );
    return record.promise;
  }

  /** Removes completed records older than ttlMs. Pending ones are never removed. */
  cleanup(): number {
    let removed = 0;
    for (const [key, rec] of this.records) {
      if (this.isExpired(rec)) {
        this.records.delete(key);
        removed++;
      }
    }
    return removed;
  }

  private live(key: string): IdemRecord<R> | undefined {
    const rec = this.records.get(key);
    if (rec && this.isExpired(rec)) {
      this.records.delete(key);
      return undefined;
    }
    return rec;
  }

  private isExpired(rec: IdemRecord<R>): boolean {
    return rec.state !== 'pending' && this.now() - rec.completedAt >= this.ttlMs;
  }
}
