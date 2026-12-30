// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// ---------- L1: seeded random numbers (the README gives you the algorithm) ----------

export function mulberry32(seed: number): () => number {
  throw new Error('TODO');
}

// ---------- L1: deterministic scheduler ----------

export type Pause = () => Promise<void>;

// L1 (thrown by run() when ready tasks run out but some are unfinished; tested in L3)
export class DeadlockError extends Error {
  override name = 'DeadlockError';
  constructor(
    readonly blocked: string[],
    readonly trace: string[],
  ) {
    super(`deadlock: ${blocked.join(', ')} can never continue`);
  }
}

export interface SchedulerOptions {
  seed?: number;
  pick?: (ready: readonly string[]) => number;
}

export class Scheduler {
  constructor(options: SchedulerOptions = {}) {
    throw new Error('TODO: implement Scheduler');
  }

  spawn(name: string, fn: (pause: Pause) => Promise<unknown>): void {
    throw new Error('TODO');
  }

  run(): Promise<string[]> {
    throw new Error('TODO');
  }
}

// ---------- L2: async mutex ----------

// L3
export class LockTimeoutError extends Error {
  override name = 'LockTimeoutError';
  constructor(ms: number) {
    super(`could not acquire lock within ${ms}ms`);
  }
}

export class AsyncMutex {
  get locked(): boolean {
    throw new Error('TODO');
  }

  get waiting(): number {
    throw new Error('TODO');
  }

  acquire(options: { timeoutMs?: number } = {}): Promise<() => void> {
    // L3: timeoutMs
    throw new Error('TODO');
  }

  runExclusive<T>(fn: () => Promise<T> | T): Promise<T> {
    throw new Error('TODO');
  }
}

// ---------- the bank ----------

export class Bank {
  constructor(initial: Record<string, number>) {
    throw new Error('TODO: implement Bank');
  }

  balance(id: string): number {
    throw new Error('TODO');
  }

  total(): number {
    throw new Error('TODO');
  }

  // L1
  transferNaive(from: string, to: string, amount: number, pause?: Pause): Promise<boolean> {
    throw new Error('TODO');
  }

  // L2
  transferLocked(from: string, to: string, amount: number, pause?: Pause): Promise<boolean> {
    throw new Error('TODO');
  }

  // L3
  transferOrdered(from: string, to: string, amount: number, pause?: Pause): Promise<boolean> {
    throw new Error('TODO');
  }
}
