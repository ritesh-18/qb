// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export class PoolTimeoutError extends Error {
  constructor(message = 'timed out waiting for a connection') {
    super(message);
    this.name = 'PoolTimeoutError';
  }
}

export class PoolClosedError extends Error {
  constructor(message = 'pool is closed') {
    super(message);
    this.name = 'PoolClosedError';
  }
}

export interface PoolOptions<T> {
  create: () => Promise<T>;
  destroy?: (conn: T) => Promise<void> | void;
  max: number;
  acquireTimeoutMs?: number; // L2
  validate?: (conn: T) => Promise<boolean> | boolean; // L2
  idleTimeoutMs?: number; // L2
  now?: () => number; // L2, default Date.now
  min?: number; // L3
  leakDetectionMs?: number; // L3
  onLeak?: (conn: T, heldMs: number) => void; // L3
}

export interface PoolStats {
  size: number; // idle + borrowed + being created/validated
  idle: number;
  borrowed: number;
  pending: number; // callers waiting in acquire()
}

export class Pool<T> {
  constructor(opts: PoolOptions<T>) {
    throw new Error('TODO: implement Pool');
  }

  get stats(): PoolStats {
    throw new Error('TODO');
  }

  acquire(): Promise<T> {
    throw new Error('TODO');
  }

  release(conn: T): void {
    throw new Error('TODO');
  }

  // L2
  evictIdle(): Promise<number> {
    throw new Error('TODO');
  }

  // L3
  ensureMin(): Promise<void> {
    throw new Error('TODO');
  }

  checkLeaks(): Array<{ conn: T; heldMs: number }> {
    throw new Error('TODO');
  }

  drain(): Promise<void> {
    throw new Error('TODO');
  }
}
