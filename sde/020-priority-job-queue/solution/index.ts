// ---------- L1: a stable binary min-heap ----------

interface HeapNode<T> {
  item: T;
  key: number;
  seq: number; // insertion counter: breaks ties so equal keys come out FIFO
}

export class PriorityQueue<T> {
  private readonly heap: HeapNode<T>[] = [];
  private seq = 0;

  get size(): number {
    return this.heap.length;
  }

  /** Lower priority number = served first. */
  push(item: T, priority: number): void {
    if (typeof priority !== 'number' || Number.isNaN(priority)) throw new RangeError('priority must be a number');
    this.heap.push({ item, key: priority, seq: this.seq++ });
    this.siftUp(this.heap.length - 1);
  }

  peek(): T | undefined {
    return this.heap[0]?.item;
  }

  pop(): T | undefined {
    const top = this.heap[0];
    if (!top) return undefined;
    const last = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.siftDown(0);
    }
    return top.item;
  }

  private less(a: HeapNode<T>, b: HeapNode<T>): boolean {
    return a.key < b.key || (a.key === b.key && a.seq < b.seq);
  }

  private siftUp(i: number): void {
    const h = this.heap;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(h[i]!, h[parent]!)) break;
      [h[i], h[parent]] = [h[parent]!, h[i]!];
      i = parent;
    }
  }

  private siftDown(i: number): void {
    const h = this.heap;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let best = i;
      if (l < h.length && this.less(h[l]!, h[best]!)) best = l;
      if (r < h.length && this.less(h[r]!, h[best]!)) best = r;
      if (best === i) return;
      [h[i], h[best]] = [h[best]!, h[i]!];
      i = best;
    }
  }
}

// ---------- L2/L3: a job queue with workers ----------

export type JobStatus = 'waiting' | 'delayed' | 'blocked' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface JobInfo<T, R> {
  id: string;
  data: T;
  priority: number;
  attempts: number;
  status: JobStatus;
  result?: R;
  error?: unknown;
}

export interface JobOptions {
  priority?: number;
  maxAttempts?: number;
  delayMs?: number;
  dependsOn?: string[];
}

export interface JobQueueOptions {
  concurrency?: number;
  maxAttempts?: number;
  agingMs?: number;
  now?: () => number;
}

export type JobHandler<T, R> = (data: T, ctx: { id: string; attempt: number }) => Promise<R>;

interface Job<T, R> extends JobInfo<T, R> {
  maxAttempts: number;
  waitingOn: Set<string>;
  dependents: string[];
  timer?: ReturnType<typeof setTimeout>;
}

export class JobQueue<T, R = unknown> {
  private readonly jobs = new Map<string, Job<T, R>>();
  private readonly ready = new PriorityQueue<string>();
  private readonly concurrency: number;
  private readonly maxAttempts: number;
  private readonly agingMs?: number;
  private readonly now: () => number;
  private running = 0;
  private started = false;
  private nextId = 1;
  private idleWaiters: (() => void)[] = [];

  constructor(
    private readonly handler: JobHandler<T, R>,
    options: JobQueueOptions = {},
  ) {
    this.concurrency = options.concurrency ?? 1;
    if (!Number.isInteger(this.concurrency) || this.concurrency < 1) {
      throw new RangeError('concurrency must be an integer >= 1');
    }
    this.maxAttempts = options.maxAttempts ?? 1;
    if (options.agingMs !== undefined && !(options.agingMs > 0)) throw new RangeError('agingMs must be > 0');
    this.agingMs = options.agingMs;
    this.now = options.now ?? Date.now;
  }

  add(data: T, options: JobOptions = {}): string {
    const priority = options.priority ?? 0;
    if (Number.isNaN(priority)) throw new RangeError('priority must be a number');
    const maxAttempts = options.maxAttempts ?? this.maxAttempts;
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new RangeError('maxAttempts must be an integer >= 1');
    const deps = options.dependsOn ?? [];
    for (const d of deps) if (!this.jobs.has(d)) throw new RangeError(`unknown dependency ${d}`);

    const id = `job-${this.nextId++}`;
    const job: Job<T, R> = {
      id,
      data,
      priority,
      attempts: 0,
      status: 'waiting',
      maxAttempts,
      waitingOn: new Set(),
      dependents: [],
    };
    this.jobs.set(id, job);

    for (const d of deps) {
      const dep = this.jobs.get(d)!;
      if (dep.status === 'completed') continue;
      if (dep.status === 'failed' || dep.status === 'cancelled') {
        job.status = 'cancelled';
        return id;
      }
      job.waitingOn.add(d);
      dep.dependents.push(id);
    }

    if (job.waitingOn.size > 0) {
      job.status = 'blocked';
    } else if ((options.delayMs ?? 0) > 0) {
      job.status = 'delayed';
      job.timer = setTimeout(() => {
        job.timer = undefined;
        if (job.status === 'delayed') this.makeReady(job);
      }, options.delayMs);
    } else {
      this.makeReady(job);
    }
    return id;
  }

  start(): void {
    this.started = true;
    this.pump();
  }

  get(id: string): JobInfo<T, R> | undefined {
    const j = this.jobs.get(id);
    if (!j) return undefined;
    const { id: jid, data, priority, attempts, status, result, error } = j;
    return { id: jid, data, priority, attempts, status, result, error };
  }

  cancel(id: string): boolean {
    const job = this.jobs.get(id);
    if (!job || !['waiting', 'delayed', 'blocked'].includes(job.status)) return false;
    if (job.timer !== undefined) clearTimeout(job.timer);
    // Lazy deletion: a cancelled id left in the heap is skipped when popped.
    this.finish(job, 'cancelled');
    return true;
  }

  onIdle(): Promise<void> {
    if (this.isIdle()) return Promise.resolve();
    return new Promise((resolve) => this.idleWaiters.push(resolve));
  }

  private makeReady(job: Job<T, R>): void {
    job.status = 'waiting';
    // Aging: ranking by priority - waited/agingMs is the same as ranking by
    // priority + enqueuedAt/agingMs, which never changes, so a plain heap works.
    const key = this.agingMs === undefined ? job.priority : job.priority + this.now() / this.agingMs;
    this.ready.push(job.id, key);
    this.pump();
  }

  private pump(): void {
    if (!this.started) return;
    while (this.running < this.concurrency && this.ready.size > 0) {
      const job = this.jobs.get(this.ready.pop()!)!;
      if (job.status !== 'waiting') continue; // cancelled while queued
      void this.run(job);
    }
    this.notifyIdle();
  }

  private async run(job: Job<T, R>): Promise<void> {
    this.running++;
    job.status = 'running';
    job.attempts++;
    try {
      job.result = await this.handler(job.data, { id: job.id, attempt: job.attempts });
      this.running--;
      this.finish(job, 'completed');
    } catch (error) {
      this.running--;
      job.error = error;
      if (job.attempts < job.maxAttempts) this.makeReady(job);
      else this.finish(job, 'failed');
    }
    this.pump();
  }

  private finish(job: Job<T, R>, status: 'completed' | 'failed' | 'cancelled'): void {
    job.status = status;
    for (const depId of job.dependents) {
      const child = this.jobs.get(depId)!;
      if (child.status !== 'blocked') continue;
      if (status === 'completed') {
        child.waitingOn.delete(job.id);
        if (child.waitingOn.size === 0) this.makeReady(child);
      } else {
        this.finish(child, 'cancelled'); // a failed or cancelled parent cancels the whole subtree
      }
    }
    this.notifyIdle();
  }

  private isIdle(): boolean {
    if (this.running > 0) return false;
    for (const j of this.jobs.values()) {
      if (j.status === 'waiting' || j.status === 'delayed' || j.status === 'blocked') return false;
    }
    return true;
  }

  private notifyIdle(): void {
    if (this.idleWaiters.length === 0 || !this.isIdle()) return;
    const waiters = this.idleWaiters;
    this.idleWaiters = [];
    for (const w of waiters) w();
  }
}
