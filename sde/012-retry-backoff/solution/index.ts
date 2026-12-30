export class RetryError extends Error {
  readonly attempts: number;
  readonly errors: unknown[];
  readonly reason: 'exhausted' | 'budget';

  constructor(attempts: number, errors: unknown[], reason: 'exhausted' | 'budget') {
    super(`Gave up after ${attempts} attempt(s) (${reason})`, { cause: errors[errors.length - 1] });
    this.name = 'RetryError';
    this.attempts = attempts;
    this.errors = errors;
    this.reason = reason;
  }
}

export class AbortError extends Error {
  constructor(message = 'The operation was aborted') {
    super(message);
    this.name = 'AbortError';
  }
}

export interface RetryOptions {
  retries: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  shouldRetry?: (error: unknown, attempt: number) => boolean;
  signal?: AbortSignal;
  maxTotalTimeMs?: number;
  now?: () => number;
}

/** Full jitter: a random delay between 0 and min(max, base * 2^retryIndex). */
export function fullJitterDelay(
  retryIndex: number,
  baseDelayMs: number,
  maxDelayMs: number,
  random: () => number,
): number {
  const cap = Math.min(maxDelayMs, baseDelayMs * 2 ** retryIndex);
  return Math.floor(random() * cap);
}

const defaultSleep = (ms: number) =>
  ms <= 0 ? Promise.resolve() : new Promise<void>((resolve) => setTimeout(resolve, ms));

function retryAfterOf(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null && 'retryAfterMs' in error) {
    const v = (error as { retryAfterMs: unknown }).retryAfterMs;
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return v;
  }
  return undefined;
}

/** Waits for `p`, but rejects with AbortError as soon as the signal fires. */
function abortable(p: Promise<void>, signal?: AbortSignal): Promise<void> {
  if (!signal) return p;
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new AbortError());
    const onAbort = () => reject(new AbortError());
    signal.addEventListener('abort', onAbort, { once: true });
    p.then(
      () => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      },
      (e) => {
        signal.removeEventListener('abort', onAbort);
        reject(e);
      },
    );
  });
}

export async function retry<T>(fn: (attempt: number) => Promise<T>, options: RetryOptions): Promise<T> {
  const { retries } = options;
  if (!Number.isInteger(retries) || retries < 0) {
    throw new RangeError('retries must be an integer >= 0');
  }
  const baseDelayMs = options.baseDelayMs ?? 0;
  const maxDelayMs = options.maxDelayMs ?? Infinity;
  const sleep = options.sleep ?? defaultSleep;
  const random = options.random ?? Math.random;
  const shouldRetry = options.shouldRetry ?? (() => true);
  const now = options.now ?? Date.now;
  const { signal, maxTotalTimeMs } = options;

  const start = now();
  const errors: unknown[] = [];

  for (let attempt = 1; ; attempt++) {
    if (signal?.aborted) throw new AbortError();
    try {
      return await fn(attempt);
    } catch (error) {
      if (signal?.aborted) throw new AbortError();
      // A non-retryable error goes straight back to the caller, unwrapped.
      if (!shouldRetry(error, attempt)) throw error;
      errors.push(error);
      if (attempt > retries) throw new RetryError(attempt, errors, 'exhausted');

      const hint = retryAfterOf(error);
      const delay = hint ?? fullJitterDelay(attempt - 1, baseDelayMs, maxDelayMs, random);

      // Don't start a wait we already know will blow the budget.
      if (maxTotalTimeMs !== undefined && now() - start + delay > maxTotalTimeMs) {
        throw new RetryError(attempt, errors, 'budget');
      }
      await abortable(sleep(delay), signal);
    }
  }
}
