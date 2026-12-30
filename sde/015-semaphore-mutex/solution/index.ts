export class TimeoutError extends Error {
  constructor(message = 'Timed out waiting for the lock') {
    super(message);
    this.name = 'TimeoutError';
  }
}

export interface AcquireOptions {
  timeoutMs?: number;
}

interface Waiter {
  resolve: () => void;
  timer?: ReturnType<typeof setTimeout>;
}

export class Semaphore {
  private permits: number;
  private readonly maxPermits: number;
  private readonly queue: Waiter[] = [];

  constructor(permits: number) {
    if (!Number.isInteger(permits) || permits < 1) {
      throw new RangeError('permits must be an integer >= 1');
    }
    this.permits = permits;
    this.maxPermits = permits;
  }

  get available(): number {
    return this.permits;
  }

  get waiting(): number {
    return this.queue.length;
  }

  acquire(options: AcquireOptions = {}): Promise<void> {
    // Only take a free permit if nobody is queued, so we never jump the line.
    if (this.permits > 0 && this.queue.length === 0) {
      this.permits--;
      return Promise.resolve();
    }
    return new Promise<void>((resolve, reject) => {
      const waiter: Waiter = { resolve };
      this.queue.push(waiter);
      if (options.timeoutMs !== undefined) {
        waiter.timer = setTimeout(() => {
          const i = this.queue.indexOf(waiter);
          if (i !== -1) this.queue.splice(i, 1);
          reject(new TimeoutError());
        }, options.timeoutMs);
      }
    });
  }

  tryAcquire(): boolean {
    if (this.permits > 0 && this.queue.length === 0) {
      this.permits--;
      return true;
    }
    return false;
  }

  release(): void {
    const next = this.queue.shift();
    if (next) {
      // Hand the permit straight to the next waiter; `permits` stays the same.
      if (next.timer !== undefined) clearTimeout(next.timer);
      next.resolve();
      return;
    }
    if (this.permits >= this.maxPermits) {
      throw new Error('release called more times than acquire');
    }
    this.permits++;
  }
}

export class Mutex {
  private readonly sem = new Semaphore(1);

  get isLocked(): boolean {
    return this.sem.available === 0;
  }

  async lock(options: AcquireOptions = {}): Promise<() => void> {
    await this.sem.acquire(options);
    let released = false;
    return () => {
      if (released) return; // calling the release function twice is harmless
      released = true;
      this.sem.release();
    };
  }

  async runExclusive<T>(fn: () => Promise<T> | T, options: AcquireOptions = {}): Promise<T> {
    const release = await this.lock(options);
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

interface RwWaiter {
  kind: 'read' | 'write';
  resolve: () => void;
}

/**
 * Many readers or one writer. Waiters are served in arrival order, and a new reader
 * never overtakes a waiting writer (writer preference). Readers queued together
 * are admitted together, so neither side can starve.
 */
export class RWLock {
  private activeReaders = 0;
  private writerActive = false;
  private readonly queue: RwWaiter[] = [];

  get readers(): number {
    return this.activeReaders;
  }

  get writing(): boolean {
    return this.writerActive;
  }

  acquireRead(): Promise<() => void> {
    return new Promise((resolve) => {
      this.queue.push({ kind: 'read', resolve: () => resolve(this.once(() => this.releaseRead())) });
      this.dispatch();
    });
  }

  acquireWrite(): Promise<() => void> {
    return new Promise((resolve) => {
      this.queue.push({ kind: 'write', resolve: () => resolve(this.once(() => this.releaseWrite())) });
      this.dispatch();
    });
  }

  async runRead<T>(fn: () => Promise<T> | T): Promise<T> {
    const release = await this.acquireRead();
    try {
      return await fn();
    } finally {
      release();
    }
  }

  async runWrite<T>(fn: () => Promise<T> | T): Promise<T> {
    const release = await this.acquireWrite();
    try {
      return await fn();
    } finally {
      release();
    }
  }

  private releaseRead(): void {
    this.activeReaders--;
    this.dispatch();
  }

  private releaseWrite(): void {
    this.writerActive = false;
    this.dispatch();
  }

  private dispatch(): void {
    while (this.queue.length > 0 && !this.writerActive) {
      const head = this.queue[0]!;
      if (head.kind === 'write') {
        if (this.activeReaders > 0) return; // wait for readers to drain
        this.queue.shift();
        this.writerActive = true;
        head.resolve();
        return;
      }
      this.queue.shift();
      this.activeReaders++;
      head.resolve();
    }
  }

  private once(fn: () => void): () => void {
    let done = false;
    return () => {
      if (done) return;
      done = true;
      fn();
    };
  }
}
