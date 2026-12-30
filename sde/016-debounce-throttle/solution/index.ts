export interface Controlled<A extends unknown[], R> {
  (...args: A): R | undefined;
  cancel(): void;
  flush(): R | undefined;
  pending(): boolean;
}

export interface DebounceOptions {
  leading?: boolean;
  trailing?: boolean;
  maxWait?: number;
}

export interface ThrottleOptions {
  leading?: boolean;
  trailing?: boolean;
}

function checkWait(waitMs: number): void {
  if (!Number.isFinite(waitMs) || waitMs < 0) throw new RangeError('waitMs must be a finite number >= 0');
}

export function debounce<A extends unknown[], R>(
  fn: (...args: A) => R,
  waitMs: number,
  options: DebounceOptions = {},
): Controlled<A, R> {
  checkWait(waitMs);
  const leading = options.leading ?? false;
  const trailing = options.trailing ?? true;
  const { maxWait } = options;
  if (maxWait !== undefined && !(maxWait >= waitMs)) throw new RangeError('maxWait must be >= waitMs');

  let timer: ReturnType<typeof setTimeout> | undefined;
  let pendingArgs: A | undefined;
  let lastResult: R | undefined;
  let lastCallTime = 0;
  let windowStart = 0; // start of the burst, or time of the last maxWait-forced call

  const invoke = () => {
    const args = pendingArgs!;
    pendingArgs = undefined;
    lastResult = fn(...args);
  };

  const delayFrom = (now: number) => {
    const quietLeft = waitMs - (now - lastCallTime);
    if (maxWait === undefined) return quietLeft;
    return Math.min(quietLeft, maxWait - (now - windowStart));
  };

  const onTimer = () => {
    const now = Date.now();
    if (now - lastCallTime >= waitMs) {
      // Quiet for long enough: the burst is over.
      timer = undefined;
      if (trailing && pendingArgs) invoke();
      pendingArgs = undefined;
      return;
    }
    // Still busy, so this must be the maxWait deadline.
    if (pendingArgs) invoke();
    windowStart = now;
    timer = setTimeout(onTimer, delayFrom(now));
  };

  const debounced = ((...args: A) => {
    const now = Date.now();
    const startOfBurst = timer === undefined;
    lastCallTime = now;
    pendingArgs = args;
    if (startOfBurst) {
      windowStart = now;
      if (leading) invoke();
    }
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(onTimer, delayFrom(now));
    return lastResult;
  }) as Controlled<A, R>;

  debounced.cancel = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    pendingArgs = undefined;
  };

  debounced.flush = () => {
    if (timer === undefined) return lastResult;
    clearTimeout(timer);
    timer = undefined;
    if (pendingArgs) invoke();
    return lastResult;
  };

  debounced.pending = () => timer !== undefined;

  return debounced;
}

export function throttle<A extends unknown[], R>(
  fn: (...args: A) => R,
  waitMs: number,
  options: ThrottleOptions = {},
): Controlled<A, R> {
  checkWait(waitMs);
  const leading = options.leading ?? true;
  const trailing = options.trailing ?? true;
  if (!leading && !trailing) throw new RangeError('leading and trailing cannot both be false');

  let timer: ReturnType<typeof setTimeout> | undefined;
  let pendingArgs: A | undefined;
  let lastResult: R | undefined;

  const invoke = (args: A) => {
    pendingArgs = undefined;
    lastResult = fn(...args);
  };

  // A window is open while `timer` is set. A trailing call opens a fresh window,
  // so two calls of fn are always at least waitMs apart.
  const onWindowEnd = () => {
    timer = undefined;
    if (trailing && pendingArgs) {
      invoke(pendingArgs);
      timer = setTimeout(onWindowEnd, waitMs);
    }
  };

  const throttled = ((...args: A) => {
    if (timer === undefined) {
      if (leading) invoke(args);
      else pendingArgs = args;
      timer = setTimeout(onWindowEnd, waitMs);
    } else {
      pendingArgs = args;
    }
    return lastResult;
  }) as Controlled<A, R>;

  throttled.cancel = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    pendingArgs = undefined;
  };

  throttled.flush = () => {
    if (timer === undefined) return lastResult;
    clearTimeout(timer);
    timer = undefined;
    if (pendingArgs) invoke(pendingArgs);
    return lastResult;
  };

  throttled.pending = () => timer !== undefined;

  return throttled;
}
