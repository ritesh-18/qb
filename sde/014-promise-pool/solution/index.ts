export type Task<T> = () => Promise<T>;

export class AbortError extends Error {
  constructor(message = 'The operation was aborted') {
    super(message);
    this.name = 'AbortError';
  }
}

function checkConcurrency(concurrency: number): void {
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError('concurrency must be an integer >= 1');
  }
}

export interface RunPoolOptions {
  stopOnError?: boolean;
}

/**
 * Runs tasks with at most `concurrency` in flight. Results keep input order.
 * Uses N workers that each pull the next index from a shared counter.
 */
export async function runPool<T>(tasks: Task<T>[], concurrency: number, options: RunPoolOptions = {}): Promise<T[]> {
  checkConcurrency(concurrency);
  const stopOnError = options.stopOnError ?? true;
  const results = new Array<T>(tasks.length);
  const errors: { index: number; error: unknown }[] = [];
  let next = 0;
  let stopped = false;

  const worker = async (): Promise<void> => {
    while (!stopped && next < tasks.length) {
      const index = next++; // safe: no await between the check and the increment
      try {
        results[index] = await tasks[index]!();
      } catch (error) {
        if (stopOnError) {
          stopped = true; // no new tasks start; in-flight ones are left to finish
          throw error;
        }
        errors.push({ index, error });
      }
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, worker);
  await Promise.all(workers);

  if (errors.length > 0) {
    errors.sort((a, b) => a.index - b.index);
    throw new AggregateError(
      errors.map((e) => e.error),
      `${errors.length} of ${tasks.length} tasks failed`,
    );
  }
  return results;
}

export function runPoolSettled<T>(tasks: Task<T>[], concurrency: number): Promise<PromiseSettledResult<T>[]> {
  const wrapped = tasks.map(
    (task): Task<PromiseSettledResult<T>> =>
      async () => {
        try {
          return { status: 'fulfilled', value: await task() };
        } catch (reason) {
          return { status: 'rejected', reason };
        }
      },
  );
  return runPool(wrapped, concurrency);
}

export interface PoolProgress {
  completed: number;
  failed: number;
  running: number;
  pending: number;
}

export interface PromisePoolOptions {
  concurrency: number;
  signal?: AbortSignal;
  onProgress?: (progress: PoolProgress) => void;
}

interface Job<T> {
  task: Task<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
}

export class PromisePool<T> {
  private readonly queue: Job<T>[] = [];
  private readonly concurrency: number;
  private readonly signal?: AbortSignal;
  private readonly onProgress?: (progress: PoolProgress) => void;
  private runningCount = 0;
  private completed = 0;
  private failed = 0;
  private paused = false;
  private idleWaiters: (() => void)[] = [];

  constructor(options: PromisePoolOptions) {
    checkConcurrency(options.concurrency);
    this.concurrency = options.concurrency;
    this.signal = options.signal;
    this.onProgress = options.onProgress;
    this.signal?.addEventListener('abort', () => this.abortQueued(), { once: true });
  }

  get running(): number {
    return this.runningCount;
  }

  get pending(): number {
    return this.queue.length;
  }

  add(task: Task<T>): Promise<T> {
    if (this.signal?.aborted) return Promise.reject(new AbortError());
    return new Promise<T>((resolve, reject) => {
      this.queue.push({ task, resolve, reject });
      this.pump();
    });
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
    this.pump();
  }

  onIdle(): Promise<void> {
    if (this.isIdle()) return Promise.resolve();
    return new Promise<void>((resolve) => this.idleWaiters.push(resolve));
  }

  private isIdle(): boolean {
    return this.runningCount === 0 && this.queue.length === 0;
  }

  private pump(): void {
    while (!this.paused && this.runningCount < this.concurrency && this.queue.length > 0) {
      const job = this.queue.shift()!;
      this.runningCount++;
      void this.run(job);
    }
  }

  private async run(job: Job<T>): Promise<void> {
    let ok = true;
    let value: T | undefined;
    let error: unknown;
    try {
      value = await job.task();
    } catch (e) {
      ok = false;
      error = e;
    }
    this.runningCount--;
    this.completed++;
    if (!ok) this.failed++;
    this.onProgress?.({
      completed: this.completed,
      failed: this.failed,
      running: this.runningCount,
      pending: this.queue.length,
    });
    if (ok) job.resolve(value as T);
    else job.reject(error);
    this.pump();
    this.notifyIdle();
  }

  private abortQueued(): void {
    // Tasks already running keep going; only queued ones are cancelled.
    const cancelled = this.queue.splice(0);
    for (const job of cancelled) job.reject(new AbortError());
    this.notifyIdle();
  }

  private notifyIdle(): void {
    if (!this.isIdle()) return;
    const waiters = this.idleWaiters;
    this.idleWaiters = [];
    for (const w of waiters) w();
  }
}
