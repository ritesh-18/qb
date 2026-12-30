export type Callback = () => void;

export class StarvationError extends Error {
  override name = 'StarvationError';
  constructor(limit: number) {
    super(`more than ${limit} microtasks in one checkpoint: the loop is starved`);
  }
}

export interface LoopOptions {
  microtaskLimit?: number; // default 10_000
}

interface Timer {
  id: number;
  due: number;
  seq: number;
  cb: Callback;
}

const byDueThenSeq = (a: { due: number; seq: number }, b: { due: number; seq: number }) => a.due - b.due || a.seq - b.seq;

/** What both loops share: output, virtual time, microtask/nextTick queues and timers. */
abstract class LoopCore {
  readonly output: string[] = [];
  protected time = 0;
  protected seq = 0;
  protected readonly timers = new Map<number, Timer>();
  protected readonly microtasks: Callback[] = [];
  protected readonly ticks: Callback[] = [];
  private nextId = 1;
  private ran = false;
  private readonly limit: number;

  constructor(options: LoopOptions = {}) {
    this.limit = options.microtaskLimit ?? 10_000;
  }

  get now(): number {
    return this.time;
  }

  log(line: string): void {
    this.output.push(line);
  }

  queueMicrotask(cb: Callback): void {
    this.microtasks.push(cb);
  }

  clearTimeout(id: number): void {
    this.timers.delete(id);
  }

  run(main: Callback): string[] {
    if (this.ran) throw new Error('run() can only be called once');
    this.ran = true;
    this.runCallback(main);
    this.loop();
    return this.output;
  }

  protected abstract loop(): void;

  protected addTimer(cb: Callback, delay: number): number {
    const id = this.nextId++;
    this.timers.set(id, { id, due: this.time + delay, seq: this.seq++, cb });
    return id;
  }

  protected dueTimers(): Timer[] {
    return [...this.timers.values()].filter((t) => t.due <= this.time).sort(byDueThenSeq);
  }

  /** One macrotask: run it, then drain nextTicks and microtasks completely. */
  protected runCallback(cb: Callback): void {
    cb();
    this.checkpoint();
  }

  // Same order as Node: all ticks, then all microtasks, and again if microtasks queued more ticks.
  private checkpoint(): void {
    let count = 0;
    const step = (cb: Callback) => {
      if (++count > this.limit) throw new StarvationError(this.limit);
      cb();
    };
    do {
      while (this.ticks.length > 0) step(this.ticks.shift()!);
      while (this.microtasks.length > 0) step(this.microtasks.shift()!);
    } while (this.ticks.length > 0);
  }
}

/** L1/L2: one task queue plus timers, like a browser tab (no rendering). */
export class EventLoop extends LoopCore {
  private readonly tasks: Callback[] = [];

  queueTask(cb: Callback): void {
    this.tasks.push(cb);
  }

  setTimeout(cb: Callback, delay = 0): number {
    return this.addTimer(cb, Number.isFinite(delay) && delay > 0 ? delay : 0);
  }

  protected loop(): void {
    for (;;) {
      const task = this.tasks.shift();
      if (task) {
        this.runCallback(task);
        continue;
      }
      if (this.timers.size === 0) return;
      // Nothing else to do: jump the clock to the earliest timer and run just that one.
      const next = [...this.timers.values()].sort(byDueThenSeq)[0]!;
      this.time = Math.max(this.time, next.due);
      this.timers.delete(next.id);
      this.runCallback(next.cb);
    }
  }
}

/** L3: Node-style phases: timers → poll (I/O) → check (setImmediate), with process.nextTick. */
export class NodeEventLoop extends LoopCore {
  private readonly io: Array<{ due: number; seq: number; cb: Callback }> = [];
  private readonly immediates: Callback[] = [];

  nextTick(cb: Callback): void {
    this.ticks.push(cb);
  }

  setTimeout(cb: Callback, delay = 1): number {
    // Node turns anything outside [1, 2^31 - 1] into 1 ms, so setTimeout(fn, 0) is really 1 ms.
    return this.addTimer(cb, delay >= 1 && delay <= 2_147_483_647 ? delay : 1);
  }

  setImmediate(cb: Callback): void {
    this.immediates.push(cb);
  }

  /** Simulates an I/O operation that completes `afterMs` from now; cb runs in the poll phase. */
  addIO(cb: Callback, afterMs = 0): void {
    this.io.push({ due: this.time + Math.max(0, afterMs), seq: this.seq++, cb });
  }

  protected loop(): void {
    while (this.timers.size > 0 || this.io.length > 0 || this.immediates.length > 0) {
      const runnable =
        this.immediates.length > 0 || this.dueTimers().length > 0 || this.io.some((e) => e.due <= this.time);
      if (!runnable) {
        // The poll phase blocks until the next timer or I/O event; in virtual time we just jump.
        const candidates = [...[...this.timers.values()].map((t) => t.due), ...this.io.map((e) => e.due)];
        this.time = Math.min(...candidates);
      }

      // timers phase
      for (const t of this.dueTimers()) {
        if (!this.timers.delete(t.id)) continue; // cleared by an earlier callback in this phase
        this.runCallback(t.cb);
      }

      // poll phase
      const ready = this.io.filter((e) => e.due <= this.time).sort(byDueThenSeq);
      for (const e of ready) this.io.splice(this.io.indexOf(e), 1);
      for (const e of ready) this.runCallback(e.cb);

      // check phase: only immediates queued before this phase started; new ones wait a full iteration
      for (const cb of this.immediates.splice(0)) this.runCallback(cb);
    }
  }
}
