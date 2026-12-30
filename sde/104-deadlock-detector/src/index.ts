// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type LockMode = 'S' | 'X'; // 'S' is L3

export class LockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LockError';
  }
}

// L2 (`cycle` is used from L3)
export class DeadlockError extends Error {
  readonly victim: string;
  readonly cycle: string[];
  constructor(victim: string, cycle: string[]) {
    super(`deadlock: ${[...cycle, cycle[0]].join(' -> ')}; aborted ${victim}`);
    this.name = 'DeadlockError';
    this.victim = victim;
    this.cycle = cycle;
  }
}

// L3
export class LockTimeoutError extends Error {
  readonly tx: string;
  readonly resource: string;
  constructor(tx: string, resource: string) {
    super(`${tx} timed out waiting for ${resource}`);
    this.name = 'LockTimeoutError';
    this.tx = tx;
    this.resource = resource;
  }
}

export class LockManager {
  // L1 (`mode` and `opts.timeoutMs` are L3)
  acquire(tx: string, resource: string, mode: LockMode = 'X', opts: { timeoutMs?: number } = {}): Promise<void> {
    throw new Error('TODO');
  }

  release(tx: string, resource: string): void {
    throw new Error('TODO');
  }

  releaseAll(tx: string): void {
    throw new Error('TODO');
  }

  holders(resource: string): string[] {
    throw new Error('TODO');
  }

  queue(resource: string): string[] {
    throw new Error('TODO');
  }

  // L2
  waitForGraph(): Record<string, string[]> {
    throw new Error('TODO');
  }
}
