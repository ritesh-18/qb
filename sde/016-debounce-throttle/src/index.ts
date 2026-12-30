// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** The function you return: callable, plus control methods. */
export interface Controlled<A extends unknown[], R> {
  (...args: A): R | undefined;
  cancel(): void; // L2
  flush(): R | undefined; // L2
  pending(): boolean; // L2
}

export interface DebounceOptions {
  leading?: boolean; // L2
  trailing?: boolean; // L2
  maxWait?: number; // L3
}

// L3
export interface ThrottleOptions {
  leading?: boolean;
  trailing?: boolean;
}

export function debounce<A extends unknown[], R>(
  fn: (...args: A) => R,
  waitMs: number,
  options: DebounceOptions = {},
): Controlled<A, R> {
  throw new Error('TODO: implement debounce');
}

// L3
export function throttle<A extends unknown[], R>(
  fn: (...args: A) => R,
  waitMs: number,
  options: ThrottleOptions = {},
): Controlled<A, R> {
  throw new Error('TODO: implement throttle');
}
