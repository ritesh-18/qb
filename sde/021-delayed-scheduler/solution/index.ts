export type MissedRunPolicy = 'skip' | 'catch-up';

export interface RunContext {
  scheduledAt: number;
  runAt: number;
  skipped: number;
}

export interface RepeatOptions {
  policy?: MissedRunPolicy;
  startDelayMs?: number;
}

interface Task {
  id: string;
  fn: (ctx: RunContext) => void;
  due: number;
  version: number; // bumped on reschedule/cancel so old heap entries are ignored
  active: boolean;
  intervalMs?: number;
  policy: MissedRunPolicy;
}

interface Entry {
  due: number;
  seq: number;
  task: Task;
  version: number;
}

/** Min-heap ordered by (due, seq): earliest first, FIFO for equal times. */
class EntryHeap {
  private readonly h: Entry[] = [];

  get size(): number {
    return this.h.length;
  }

  peek(): Entry | undefined {
    return this.h[0];
  }

  push(e: Entry): void {
    const h = this.h;
    h.push(e);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(h[i]!, h[p]!)) break;
      [h[i], h[p]] = [h[p]!, h[i]!];
      i = p;
    }
  }

  pop(): Entry | undefined {
    const h = this.h;
    const top = h[0];
    if (!top) return undefined;
    const last = h.pop()!;
    if (h.length > 0) {
      h[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let b = i;
        if (l < h.length && this.less(h[l]!, h[b]!)) b = l;
        if (r < h.length && this.less(h[r]!, h[b]!)) b = r;
        if (b === i) break;
        [h[i], h[b]] = [h[b]!, h[i]!];
        i = b;
      }
    }
    return top;
  }

  private less(a: Entry, b: Entry): boolean {
    return a.due < b.due || (a.due === b.due && a.seq < b.seq);
  }
}

function checkDelay(ms: number, name: string): void {
  if (!Number.isFinite(ms) || ms < 0) throw new RangeError(`${name} must be a finite number >= 0`);
}

export class Scheduler {
  private readonly heap = new EntryHeap();
  private readonly tasks = new Map<string, Task>();
  private readonly now: () => number;
  private seq = 0;
  private nextId = 1;

  constructor(options: { now: () => number }) {
    this.now = options.now;
  }

  get pending(): number {
    return this.tasks.size;
  }

  schedule(fn: (ctx: RunContext) => void, delayMs: number): string {
    checkDelay(delayMs, 'delayMs');
    return this.add(fn, this.now() + delayMs, undefined, 'skip');
  }

  scheduleRepeating(fn: (ctx: RunContext) => void, intervalMs: number, options: RepeatOptions = {}): string {
    if (!Number.isFinite(intervalMs) || intervalMs <= 0) throw new RangeError('intervalMs must be > 0');
    const start = options.startDelayMs ?? intervalMs;
    checkDelay(start, 'startDelayMs');
    return this.add(fn, this.now() + start, intervalMs, options.policy ?? 'skip');
  }

  cancel(id: string): boolean {
    const task = this.tasks.get(id);
    if (!task) return false;
    task.active = false;
    task.version++; // lazy deletion: its heap entry is now stale
    this.tasks.delete(id);
    return true;
  }

  reschedule(id: string, delayMs: number): boolean {
    checkDelay(delayMs, 'delayMs');
    const task = this.tasks.get(id);
    if (!task) return false;
    task.version++;
    task.due = this.now() + delayMs;
    this.pushEntry(task);
    return true;
  }

  nextDueTime(): number | undefined {
    this.dropStale();
    return this.heap.peek()?.due;
  }

  /** Runs every task due at or before now(), earliest first. Returns how many callbacks ran. */
  tick(): number {
    const t = this.now();
    let ran = 0;
    for (;;) {
      this.dropStale();
      const top = this.heap.peek();
      if (!top || top.due > t) break;
      this.heap.pop();
      const task = top.task;
      const scheduledAt = top.due;

      if (task.intervalMs === undefined) {
        this.tasks.delete(task.id);
        task.active = false;
        task.fn({ scheduledAt, runAt: t, skipped: 0 });
        ran++;
        continue;
      }

      const interval = task.intervalMs;
      if (task.policy === 'skip') {
        // Run once for the most recent slot; jump the schedule past now.
        const skipped = Math.floor((t - scheduledAt) / interval);
        const latest = scheduledAt + skipped * interval;
        task.due = latest + interval;
        this.pushEntry(task);
        task.fn({ scheduledAt: latest, runAt: t, skipped });
      } else {
        // Catch up: next slot is planned time + interval (not run time), so it may already be due.
        task.due = scheduledAt + interval;
        this.pushEntry(task);
        task.fn({ scheduledAt, runAt: t, skipped: 0 });
      }
      ran++;
    }
    return ran;
  }

  private add(fn: (ctx: RunContext) => void, due: number, intervalMs: number | undefined, policy: MissedRunPolicy) {
    const id = `t${this.nextId++}`;
    const task: Task = { id, fn, due, version: 0, active: true, intervalMs, policy };
    this.tasks.set(id, task);
    this.pushEntry(task);
    return id;
  }

  private pushEntry(task: Task): void {
    this.heap.push({ due: task.due, seq: this.seq++, task, version: task.version });
  }

  private dropStale(): void {
    for (;;) {
      const top = this.heap.peek();
      if (!top || (top.task.active && top.version === top.task.version)) return;
      this.heap.pop();
    }
  }
}
