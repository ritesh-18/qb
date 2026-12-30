// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// L3
export type BreakReason = 'timeout' | 'abort' | 'action' | 'reset';

// L3
export class BrokenBarrierError extends Error {
  readonly reason: BreakReason;
  constructor(reason: BreakReason, options?: { cause?: unknown }) {
    super(`barrier is broken (${reason})`, options);
    this.name = 'BrokenBarrierError';
    this.reason = reason;
  }
}

// L1
export class CountDownLatch {
  constructor(count: number) {
    throw new Error('TODO: implement CountDownLatch');
  }

  getCount(): number {
    throw new Error('TODO');
  }

  countDown(): void {
    throw new Error('TODO');
  }

  /** Resolves true when the count reaches zero. L3: `timeoutMs` makes it resolve false on timeout. */
  wait(opts: { timeoutMs?: number } = {}): Promise<boolean> {
    throw new Error('TODO');
  }
}

export interface ArriveOptions {
  timeoutMs?: number; // L3
  signal?: AbortSignal; // L3
}

// L2
export class CyclicBarrier {
  constructor(parties: number, barrierAction?: () => void) {
    throw new Error('TODO: implement CyclicBarrier');
  }

  getParties(): number {
    throw new Error('TODO');
  }

  getNumberWaiting(): number {
    throw new Error('TODO');
  }

  getTripCount(): number {
    throw new Error('TODO');
  }

  /** Resolves with parties - 1 for the first arrival, 0 for the last. */
  arrive(opts: ArriveOptions = {}): Promise<number> {
    throw new Error('TODO');
  }

  // L3
  isBroken(): boolean {
    throw new Error('TODO');
  }

  reset(): void {
    throw new Error('TODO');
  }
}
