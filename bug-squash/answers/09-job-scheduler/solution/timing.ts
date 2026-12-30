/** Time source in epoch milliseconds. */
export interface Clock {
  now(): number;
}

export class ManualClock implements Clock {
  constructor(private current = 0) {}
  now(): number {
    return this.current;
  }
  set(ms: number): void {
    this.current = ms;
  }
  advance(ms: number): void {
    this.current += ms;
  }
}

/** Waits `ms` milliseconds. Injected so tests don't really wait. */
export type Sleep = (ms: number) => Promise<void>;

export const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Next run time on the job's fixed grid (scheduledFor + k * interval),
 * strictly after `now`. Runs that were missed are skipped, not replayed.
 */
export function nextSlot(scheduledFor: number, intervalMs: number, now: number): number {
  let next = scheduledFor + intervalMs;
  while (next <= now) next += intervalMs;
  return next;
}

/** Exponential backoff: base, 2 x base, 4 x base... `retryNumber` starts at 1. */
export function backoffDelay(baseDelayMs: number, retryNumber: number): number {
  return baseDelayMs * 2 ** (retryNumber - 1);
}
