import { backoffDelay, type Sleep } from './timing';

export interface RetryOptions {
  /** Retries after the first attempt. maxRetries = 2 means up to 3 attempts. */
  maxRetries: number;
  baseDelayMs: number;
  sleep: Sleep;
}

export class RetriesExhaustedError extends Error {
  constructor(readonly attempts: number, readonly lastError: unknown) {
    super(`gave up after ${attempts} attempts: ${lastError instanceof Error ? lastError.message : String(lastError)}`);
    this.name = 'RetriesExhaustedError';
  }
}

export interface RetryResult<T> {
  value: T;
  attempts: number;
}

/** Calls fn until it succeeds or the retries run out. `attempt` starts at 1. */
export async function runWithRetry<T>(
  fn: (attempt: number) => Promise<T>,
  options: RetryOptions,
): Promise<RetryResult<T>> {
  let lastError: unknown;
  const maxAttempts = options.maxRetries + 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (attempt > 1) {
      await options.sleep(backoffDelay(options.baseDelayMs, attempt - 1));
    }
    try {
      return { value: await fn(attempt), attempts: attempt };
    } catch (err) {
      lastError = err;
    }
  }
  throw new RetriesExhaustedError(maxAttempts, lastError);
}
