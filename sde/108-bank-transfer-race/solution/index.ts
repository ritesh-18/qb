// ---------- seeded random numbers ----------

/** mulberry32: a tiny, well-known 32-bit PRNG. Same seed, same sequence. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- deterministic scheduler ----------

export type Pause = () => Promise<void>;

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

interface TaskState {
  name: string;
  fn: (pause: Pause) => Promise<unknown>;
  done: boolean;
  resume?: () => void;
}

// Captured at load time so fake timers in a test can't replace it.
const realSetImmediate = globalThis.setImmediate;
// setImmediate runs after the microtask queue is empty: by then the resumed task has
// either paused again, finished, or blocked on a promise that only another task can resolve.
const settle = () => new Promise<void>((r) => realSetImmediate(r));

export class Scheduler {
  private readonly tasks: TaskState[] = [];
  private readonly ready: TaskState[] = [];
  private readonly errors: unknown[] = [];
  private readonly pick: (ready: readonly string[]) => number;
  private started = false;

  constructor(options: SchedulerOptions = {}) {
    const rng = mulberry32(options.seed ?? 1);
    this.pick = options.pick ?? ((ready) => Math.floor(rng() * ready.length));
  }

  spawn(name: string, fn: (pause: Pause) => Promise<unknown>): void {
    if (this.started) throw new Error('cannot spawn after run() has started');
    this.tasks.push({ name, fn, done: false });
  }

  async run(): Promise<string[]> {
    if (this.started) throw new Error('run() can only be called once');
    this.started = true;
    for (const t of this.tasks) {
      const pause: Pause = () => new Promise<void>((r) => this.park(t, r));
      new Promise<void>((r) => this.park(t, r))
        .then(() => t.fn(pause))
        .then(
          () => (t.done = true),
          (err) => {
            t.done = true;
            this.errors.push(err);
          },
        );
    }

    const trace: string[] = [];
    for (;;) {
      if (this.errors.length > 0) throw this.errors[0];
      if (this.ready.length === 0) {
        const blocked = this.tasks.filter((t) => !t.done).map((t) => t.name);
        if (blocked.length > 0) throw new DeadlockError(blocked, trace);
        return trace;
      }
      const i = this.pick(this.ready.map((t) => t.name));
      if (!Number.isInteger(i) || i < 0 || i >= this.ready.length) throw new RangeError(`pick returned ${i}`);
      const [t] = this.ready.splice(i, 1) as [TaskState];
      trace.push(t.name);
      const resume = t.resume!;
      t.resume = undefined;
      resume();
      await settle();
    }
  }

  private park(t: TaskState, resume: () => void): void {
    t.resume = resume;
    this.ready.push(t);
  }
}

// ---------- async mutex ----------

export class LockTimeoutError extends Error {
  override name = 'LockTimeoutError';
  constructor(ms: number) {
    super(`could not acquire lock within ${ms}ms`);
  }
}

export class AsyncMutex {
  private held = false;
  private readonly waiters: Array<() => void> = [];

  get locked(): boolean {
    return this.held;
  }

  get waiting(): number {
    return this.waiters.length;
  }

  /** Resolves with a release function. Waiters are served first come, first served. */
  acquire(options: { timeoutMs?: number } = {}): Promise<() => void> {
    if (!this.held) {
      this.held = true;
      return Promise.resolve(this.releaser());
    }
    return new Promise((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const grant = () => {
        clearTimeout(timer);
        resolve(this.releaser());
      };
      if (options.timeoutMs !== undefined) {
        const ms = options.timeoutMs;
        timer = setTimeout(() => {
          // Remove ourselves, or a later release would hand the lock to nobody.
          const idx = this.waiters.indexOf(grant);
          if (idx >= 0) this.waiters.splice(idx, 1);
          reject(new LockTimeoutError(ms));
        }, ms);
      }
      this.waiters.push(grant);
    });
  }

  async runExclusive<T>(fn: () => Promise<T> | T): Promise<T> {
    const release = await this.acquire();
    try {
      return await fn();
    } finally {
      release();
    }
  }

  private releaser(): () => void {
    let released = false;
    return () => {
      if (released) return; // a second call must not release someone else's hold
      released = true;
      const next = this.waiters.shift();
      if (next) next(); // hand over directly: `held` stays true, so nobody can barge in
      else this.held = false;
    };
  }
}

// ---------- the bank ----------

const noPause: Pause = () => Promise.resolve();

export class Bank {
  private readonly balances = new Map<string, number>();
  private readonly locks = new Map<string, AsyncMutex>();

  constructor(initial: Record<string, number>) {
    for (const [id, amount] of Object.entries(initial)) {
      this.balances.set(id, amount);
      this.locks.set(id, new AsyncMutex());
    }
  }

  balance(id: string): number {
    const b = this.balances.get(id);
    if (b === undefined) throw new Error(`unknown account: ${id}`);
    return b;
  }

  total(): number {
    let sum = 0;
    for (const b of this.balances.values()) sum += b;
    return sum;
  }

  /** L1: read, pause, write. Correct alone, wrong under interleaving. */
  async transferNaive(from: string, to: string, amount: number, pause: Pause = noPause): Promise<boolean> {
    this.validate(from, to, amount);
    return this.move(from, to, amount, pause);
  }

  /** L2: lock `from`, then `to`. Safe from lost updates, but A→B with B→A can deadlock. */
  async transferLocked(from: string, to: string, amount: number, pause: Pause = noPause): Promise<boolean> {
    this.validate(from, to, amount);
    return this.withLocks(from, to, () => this.move(from, to, amount, pause), pause);
  }

  /** L3: always lock in a global order (sorted ids), so no cycle of waits can form. */
  async transferOrdered(from: string, to: string, amount: number, pause: Pause = noPause): Promise<boolean> {
    this.validate(from, to, amount);
    const [first, second] = from < to ? [from, to] : [to, from];
    return this.withLocks(first, second, () => this.move(from, to, amount, pause), pause);
  }

  private async withLocks<T>(first: string, second: string, body: () => Promise<T>, pause: Pause): Promise<T> {
    const r1 = await this.locks.get(first)!.acquire();
    try {
      await pause(); // the gap between the two acquires is where deadlocks happen
      const r2 = await this.locks.get(second)!.acquire();
      try {
        return await body();
      } finally {
        r2();
      }
    } finally {
      r1();
    }
  }

  private async move(from: string, to: string, amount: number, pause: Pause): Promise<boolean> {
    const a = this.balance(from);
    await pause();
    if (a < amount) return false;
    this.balances.set(from, a - amount);
    await pause();
    const b = this.balance(to);
    await pause();
    this.balances.set(to, b + amount);
    return true;
  }

  private validate(from: string, to: string, amount: number): void {
    this.balance(from);
    this.balance(to);
    if (from === to) throw new RangeError('cannot transfer to the same account');
    if (!Number.isFinite(amount) || amount <= 0) throw new RangeError('amount must be a positive number');
  }
}
