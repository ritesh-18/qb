// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// The two error classes are provided so the tests can check for them.
export class RetryError extends Error {
  readonly attempts: number;
  readonly errors: unknown[];
  readonly reason: 'exhausted' | 'budget'; // 'budget' is L3

  constructor(attempts: number, errors: unknown[], reason: 'exhausted' | 'budget') {
    super(`Gave up after ${attempts} attempt(s) (${reason})`, { cause: errors[errors.length - 1] });
    this.name = 'RetryError';
    this.attempts = attempts;
    this.errors = errors;
    this.reason = reason;
  }
}

// L3
export class AbortError extends Error {
  constructor(message = 'The operation was aborted') {
    super(message);
    this.name = 'AbortError';
  }
}

export interface RetryOptions {
  retries: number;
  baseDelayMs?: number; // L2
  maxDelayMs?: number; // L2
  sleep?: (ms: number) => Promise<void>; // L2
  random?: () => number; // L2
  shouldRetry?: (error: unknown, attempt: number) => boolean; // L2
  signal?: AbortSignal; // L3
  maxTotalTimeMs?: number; // L3
  now?: () => number; // L3
}

// L2
export function fullJitterDelay(
  retryIndex: number,
  baseDelayMs: number,
  maxDelayMs: number,
  random: () => number,
): number {
  throw new Error('TODO');
}

export function retry<T>(fn: (attempt: number) => Promise<T>, options: RetryOptions): Promise<T> {
  throw new Error('TODO: implement retry');
}
