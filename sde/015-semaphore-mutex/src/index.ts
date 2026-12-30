// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// Provided so the tests can check for it. (L2)
export class TimeoutError extends Error {
  constructor(message = 'Timed out waiting for the lock') {
    super(message);
    this.name = 'TimeoutError';
  }
}

export interface AcquireOptions {
  timeoutMs?: number; // L2
}

export class Semaphore {
  constructor(permits: number) {
    throw new Error('TODO: implement Semaphore');
  }

  get available(): number {
    throw new Error('TODO');
  }

  get waiting(): number {
    throw new Error('TODO');
  }

  acquire(options: AcquireOptions = {}): Promise<void> {
    throw new Error('TODO');
  }

  release(): void {
    throw new Error('TODO');
  }

  // L2
  tryAcquire(): boolean {
    throw new Error('TODO');
  }
}

// L2
export class Mutex {
  constructor() {
    throw new Error('TODO: implement Mutex');
  }

  get isLocked(): boolean {
    throw new Error('TODO');
  }

  lock(options: AcquireOptions = {}): Promise<() => void> {
    throw new Error('TODO');
  }

  runExclusive<T>(fn: () => Promise<T> | T, options: AcquireOptions = {}): Promise<T> {
    throw new Error('TODO');
  }
}

// L3
export class RWLock {
  constructor() {
    throw new Error('TODO: implement RWLock');
  }

  get readers(): number {
    throw new Error('TODO');
  }

  get writing(): boolean {
    throw new Error('TODO');
  }

  acquireRead(): Promise<() => void> {
    throw new Error('TODO');
  }

  acquireWrite(): Promise<() => void> {
    throw new Error('TODO');
  }

  runRead<T>(fn: () => Promise<T> | T): Promise<T> {
    throw new Error('TODO');
  }

  runWrite<T>(fn: () => Promise<T> | T): Promise<T> {
    throw new Error('TODO');
  }
}
