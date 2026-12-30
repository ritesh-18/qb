// Reference solution: CountDownLatch and CyclicBarrier for async JavaScript.

export type BreakReason = 'timeout' | 'abort' | 'action' | 'reset';

export class BrokenBarrierError extends Error {
  readonly reason: BreakReason;
  constructor(reason: BreakReason, options?: { cause?: unknown }) {
    super(`barrier is broken (${reason})`, options);
    this.name = 'BrokenBarrierError';
    this.reason = reason;
  }
}

export class CountDownLatch {
  private count: number;
  private waiters: Array<() => void> = [];

  constructor(count: number) {
    if (!Number.isInteger(count) || count < 0) throw new RangeError('count must be an integer >= 0');
    this.count = count;
  }

  getCount(): number {
    return this.count;
  }

  countDown(): void {
    if (this.count === 0) return;
    this.count--;
    if (this.count === 0) {
      for (const w of this.waiters.splice(0)) w();
    }
  }

  /**
   * Resolves `true` once the count reaches zero.
   * L3: with `timeoutMs`, resolves `false` if time runs out first (like Java's await(timeout)).
   */
  wait(opts: { timeoutMs?: number } = {}): Promise<boolean> {
    if (this.count === 0) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const waiter = () => {
        if (timer !== undefined) clearTimeout(timer);
        resolve(true);
      };
      this.waiters.push(waiter);
      if (opts.timeoutMs !== undefined) {
        timer = setTimeout(() => {
          this.waiters = this.waiters.filter((w) => w !== waiter);
          resolve(false);
        }, opts.timeoutMs);
      }
    });
  }
}

interface Waiter {
  resolve(index: number): void;
  reject(e: Error): void;
  cleanup(): void;
}

// One object per generation. Breaking or tripping replaces it, so a late
// timer from an old generation can never break the new one.
interface Generation {
  waiters: Waiter[];
  broken: boolean;
  brokenReason?: BreakReason;
}

export interface ArriveOptions {
  timeoutMs?: number; // L3
  signal?: AbortSignal; // L3
}

export class CyclicBarrier {
  private readonly parties: number;
  private readonly action?: () => void;
  private gen: Generation = { waiters: [], broken: false };
  private trips = 0;

  constructor(parties: number, barrierAction?: () => void) {
    if (!Number.isInteger(parties) || parties < 1) throw new RangeError('parties must be an integer >= 1');
    this.parties = parties;
    this.action = barrierAction;
  }

  getParties(): number {
    return this.parties;
  }

  getNumberWaiting(): number {
    return this.gen.broken ? 0 : this.gen.waiters.length;
  }

  /** How many times the barrier has tripped (completed generations). */
  getTripCount(): number {
    return this.trips;
  }

  isBroken(): boolean {
    return this.gen.broken;
  }

  /**
   * Resolves with the arrival index: parties - 1 for the first to arrive, 0 for the last.
   */
  arrive(opts: ArriveOptions = {}): Promise<number> {
    const gen = this.gen;
    if (gen.broken) return Promise.reject(new BrokenBarrierError(gen.brokenReason ?? 'reset'));
    if (opts.signal?.aborted) {
      this.breakBarrier(gen, 'abort');
      return Promise.reject(new BrokenBarrierError('abort'));
    }

    const index = this.parties - 1 - gen.waiters.length;

    if (index === 0) {
      // Last to arrive: run the action, then release everyone, then start a new generation.
      try {
        this.action?.();
      } catch (err) {
        this.breakBarrier(gen, 'action', err);
        return Promise.reject(new BrokenBarrierError('action', { cause: err }));
      }
      for (const [i, w] of gen.waiters.entries()) {
        w.cleanup();
        w.resolve(this.parties - 1 - i);
      }
      this.trips++;
      this.gen = { waiters: [], broken: false };
      return Promise.resolve(0);
    }

    return new Promise<number>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const onAbort = () => this.breakBarrier(gen, 'abort');
      const cleanup = () => {
        if (timer !== undefined) clearTimeout(timer);
        opts.signal?.removeEventListener('abort', onAbort);
      };
      gen.waiters.push({ resolve, reject, cleanup });
      if (opts.timeoutMs !== undefined) {
        timer = setTimeout(() => this.breakBarrier(gen, 'timeout'), opts.timeoutMs);
      }
      opts.signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  /**
   * Breaks the current generation if anyone is waiting (they reject with reason 'reset'),
   * then starts a fresh, unbroken generation.
   */
  reset(): void {
    const old = this.gen;
    if (!old.broken && old.waiters.length > 0) this.breakBarrier(old, 'reset');
    this.gen = { waiters: [], broken: false };
  }

  private breakBarrier(gen: Generation, reason: BreakReason, cause?: unknown): void {
    if (gen.broken) return;
    gen.broken = true;
    gen.brokenReason = reason;
    for (const w of gen.waiters.splice(0)) {
      w.cleanup();
      w.reject(new BrokenBarrierError(reason, cause === undefined ? undefined : { cause }));
    }
  }
}
