// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// L2
export class IdempotencyConflictError extends Error {
  override name = 'IdempotencyConflictError';
}

/** An error with an HTTP-like status code, so the cache policy can tell 4xx from 5xx. (L3) */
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

/** A sha256 hex digest of the request, the same for objects that differ only in key order. */
export function fingerprint(request: unknown): string {
  throw new Error('TODO');
}

// L3: true for errors whose numeric `status` is 400..499
export function defaultShouldCacheError(error: unknown): boolean {
  throw new Error('TODO');
}

export class IdempotencyStore<R> {
  constructor(options: IdempotencyOptions = {}) {
    throw new Error('TODO: implement IdempotencyStore');
  }

  get size(): number {
    throw new Error('TODO');
  }

  // L1 (the request argument is used from L2)
  execute(key: string, fn: () => Promise<R>, request?: unknown): Promise<R> {
    throw new Error('TODO');
  }

  // L3
  cleanup(): number {
    throw new Error('TODO');
  }
}
