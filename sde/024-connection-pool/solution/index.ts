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
  now?: () => number; // L2
  min?: number; // L3
  leakDetectionMs?: number; // L3
  onLeak?: (conn: T, heldMs: number) => void; // L3
}

export interface PoolStats {
  size: number;
  idle: number;
  borrowed: number;
  pending: number;
}

interface Waiter<T> {
  resolve: (c: T) => void;
  reject: (e: Error) => void;
  timer?: ReturnType<typeof setTimeout>;
  done: boolean;
}

export class Pool<T> {
  private readonly opts: PoolOptions<T>;
  private readonly now: () => number;
  private idle: { conn: T; since: number }[] = []; // stack: last element = most recently released
  private readonly borrowed = new Map<T, number>(); // conn -> borrowedAt
  private readonly leakReported = new Set<T>();
  private waiters: Waiter<T>[] = [];
  private inFlight = 0; // being created or validated: counted in size so we never exceed max
  private closing = false;
  private readonly destroying = new Set<Promise<void>>();
  private onEmpty: (() => void) | null = null;

  constructor(opts: PoolOptions<T>) {
    if (!Number.isInteger(opts.max) || opts.max < 1) throw new RangeError('max must be an integer >= 1');
    const min = opts.min ?? 0;
    if (!Number.isInteger(min) || min < 0 || min > opts.max) throw new RangeError('min must be between 0 and max');
    this.opts = opts;
    this.now = opts.now ?? Date.now;
  }

  get stats(): PoolStats {
    return {
      size: this.idle.length + this.borrowed.size + this.inFlight,
      idle: this.idle.length,
      borrowed: this.borrowed.size,
      pending: this.waiters.length,
    };
  }

  acquire(): Promise<T> {
    if (this.closing) return Promise.reject(new PoolClosedError());
    return new Promise<T>((resolve, reject) => {
      const w: Waiter<T> = { resolve, reject, done: false };
      const ms = this.opts.acquireTimeoutMs;
      if (ms !== undefined) {
        w.timer = setTimeout(() => {
          if (w.done) return;
          w.done = true;
          this.waiters = this.waiters.filter((x) => x !== w);
          reject(new PoolTimeoutError(`no connection available within ${ms} ms`));
        }, ms);
      }
      this.waiters.push(w);
      this.pump();
    });
  }

  release(conn: T): void {
    if (!this.borrowed.has(conn)) throw new Error('connection is not borrowed from this pool');
    this.borrowed.delete(conn);
    this.leakReported.delete(conn);
    this.putBack(conn);
  }

  /** Destroys idle connections unused for idleTimeoutMs or more, keeping at least `min`. */
  async evictIdle(): Promise<number> {
    const timeout = this.opts.idleTimeoutMs;
    if (timeout === undefined) return 0;
    const t = this.now();
    const min = this.opts.min ?? 0;
    let removable = this.stats.size - min;
    const keep: { conn: T; since: number }[] = [];
    const evicted: T[] = [];
    // idle[0] is the oldest, so evict from the front
    for (const item of this.idle) {
      if (removable > 0 && t - item.since >= timeout) {
        evicted.push(item.conn);
        removable--;
      } else {
        keep.push(item);
      }
    }
    this.idle = keep;
    await Promise.all(evicted.map((c) => this.destroy(c)));
    return evicted.length;
  }

  /** Creates idle connections until size >= min. */
  async ensureMin(): Promise<void> {
    const min = this.opts.min ?? 0;
    const missing = min - this.stats.size;
    if (missing <= 0 || this.closing) return;
    this.inFlight += missing;
    await Promise.all(
      Array.from({ length: missing }, async () => {
        try {
          const c = await this.opts.create();
          this.inFlight--;
          this.putBack(c);
        } catch (e) {
          this.inFlight--;
          throw e;
        }
      }),
    );
  }

  /** Returns connections held for leakDetectionMs or longer. Calls onLeak once per borrow. */
  checkLeaks(): Array<{ conn: T; heldMs: number }> {
    const limit = this.opts.leakDetectionMs;
    if (limit === undefined) return [];
    const t = this.now();
    const out: Array<{ conn: T; heldMs: number }> = [];
    for (const [conn, since] of this.borrowed) {
      const heldMs = t - since;
      if (heldMs >= limit) {
        out.push({ conn, heldMs });
        if (!this.leakReported.has(conn)) {
          this.leakReported.add(conn);
          this.opts.onLeak?.(conn, heldMs);
        }
      }
    }
    return out;
  }

  /** Stops new acquires, fails waiters, waits for borrowed connections, destroys everything. */
  async drain(): Promise<void> {
    if (!this.closing) {
      this.closing = true;
      for (const w of this.waiters) this.settleReject(w, new PoolClosedError());
      this.waiters = [];
      const idle = this.idle;
      this.idle = [];
      for (const { conn } of idle) this.destroy(conn);
    }
    if (this.borrowed.size + this.inFlight > 0) {
      await new Promise<void>((resolve) => {
        const prev = this.onEmpty;
        this.onEmpty = () => {
          prev?.();
          resolve();
        };
      });
    }
    await Promise.all([...this.destroying]);
  }

  // ---- internals ----

  private putBack(conn: T): void {
    if (this.closing) {
      this.destroy(conn);
      this.checkEmpty();
      return;
    }
    this.idle.push({ conn, since: this.now() });
    this.pump();
  }

  private pump(): void {
    while (this.waiters.length > 0) {
      const size = this.stats.size;
      const item = this.idle.pop(); // LIFO: reuse the warmest connection
      if (item) {
        const w = this.waiters.shift()!;
        this.checkout(w, item.conn);
      } else if (size < this.opts.max) {
        const w = this.waiters.shift()!;
        this.inFlight++;
        this.opts.create().then(
          (c) => {
            this.inFlight--;
            this.give(w, c);
          },
          (err: Error) => {
            this.inFlight--;
            this.settleReject(w, err);
            this.checkEmpty();
            this.pump();
          },
        );
      } else {
        break;
      }
    }
  }

  /** Validate an idle connection before handing it out. */
  private checkout(w: Waiter<T>, conn: T): void {
    const validate = this.opts.validate;
    if (!validate) {
      this.give(w, conn);
      return;
    }
    this.inFlight++;
    Promise.resolve()
      .then(() => validate(conn))
      .catch(() => false)
      .then((ok) => {
        this.inFlight--;
        if (ok) {
          this.give(w, conn);
        } else {
          this.destroy(conn);
          if (!w.done) this.waiters.unshift(w); // keep its place in line
          this.checkEmpty();
          this.pump();
        }
      });
  }

  private give(w: Waiter<T>, conn: T): void {
    if (w.done) {
      // the waiter timed out or the pool closed meanwhile
      this.putBack(conn);
      return;
    }
    w.done = true;
    if (w.timer) clearTimeout(w.timer);
    this.borrowed.set(conn, this.now());
    w.resolve(conn);
  }

  private settleReject(w: Waiter<T>, err: Error): void {
    if (w.done) return;
    w.done = true;
    if (w.timer) clearTimeout(w.timer);
    w.reject(err);
  }

  private destroy(conn: T): Promise<void> {
    const p = Promise.resolve()
      .then(() => this.opts.destroy?.(conn))
      .catch(() => undefined);
    this.destroying.add(p);
    void p.then(() => this.destroying.delete(p));
    return p;
  }

  private checkEmpty(): void {
    if (this.closing && this.borrowed.size + this.inFlight === 0 && this.onEmpty) {
      const cb = this.onEmpty;
      this.onEmpty = null;
      cb();
    }
  }
}
