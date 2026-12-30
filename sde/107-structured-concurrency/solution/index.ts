export type CancelReason = 'task-failed' | 'timeout' | 'parent-cancelled' | 'aborted';

export class CancelledError extends Error {
  override name = 'CancelledError';
  constructor(
    readonly reason: CancelReason,
    options?: { cause?: unknown },
  ) {
    super(`task group cancelled: ${reason}`, options);
  }
}

export class TaskGroupError extends AggregateError {
  override name = 'TaskGroupError';
  constructor(errors: unknown[]) {
    super(errors, `${errors.length} task(s) failed`);
  }
}

export type Task<T> = (signal: AbortSignal) => Promise<T> | T;

export interface TaskGroupOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

function isCancellation(err: unknown): boolean {
  return err instanceof CancelledError || (err instanceof Error && err.name === 'AbortError');
}

export class TaskGroup {
  private readonly controller = new AbortController();
  private readonly pending = new Set<Promise<unknown>>();
  private readonly errors: unknown[] = [];
  private readonly cleanups: Array<() => void | Promise<void>> = [];
  private closed = false;

  private constructor() {}

  /** Runs body, waits for every task it spawned, and only then settles. */
  static run<T>(body: (group: TaskGroup) => Promise<T> | T, options: TaskGroupOptions = {}): Promise<T> {
    return new TaskGroup().execute(body, options.signal, options.timeoutMs, 'aborted');
  }

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  spawn<T>(task: Task<T>): Promise<T> {
    if (this.closed) throw new Error('TaskGroup is closed: spawn inside run() only');
    const p = (async () => task(this.signal))(); // async wrapper turns a sync throw into a rejection
    this.pending.add(p);
    // This handler also marks the rejection as handled, so ignoring spawn's result is safe.
    p.then(
      () => this.pending.delete(p),
      (err) => {
        this.pending.delete(p);
        this.fail(err);
      },
    );
    return p;
  }

  /** A child group. Cancelling this group cancels the child; a failed child is a failed task here. */
  subgroup<T>(body: (group: TaskGroup) => Promise<T> | T, options: { timeoutMs?: number } = {}): Promise<T> {
    return this.spawn(() => new TaskGroup().execute(body, this.signal, options.timeoutMs, 'parent-cancelled'));
  }

  /** Registers cleanup that runs after every task has settled, last registered first. */
  defer(cleanup: () => void | Promise<void>): void {
    if (this.closed) throw new Error('TaskGroup is closed');
    this.cleanups.push(cleanup);
  }

  private async execute<T>(
    body: (group: TaskGroup) => Promise<T> | T,
    outer: AbortSignal | undefined,
    timeoutMs: number | undefined,
    outerReason: CancelReason,
  ): Promise<T> {
    const onOuterAbort = () => this.cancel(new CancelledError(outerReason, { cause: outer?.reason }));
    if (outer?.aborted) onOuterAbort();
    else outer?.addEventListener('abort', onOuterAbort, { once: true });
    const timer = timeoutMs === undefined ? undefined : setTimeout(() => this.cancel(new CancelledError('timeout')), timeoutMs);

    let result: T | undefined;
    this.spawn(() => body(this)).then((v) => (result = v), () => {});

    // Tasks may spawn more tasks, so loop until nothing is left.
    while (this.pending.size > 0) await Promise.allSettled([...this.pending]);
    this.closed = true;
    clearTimeout(timer);
    outer?.removeEventListener('abort', onOuterAbort);

    for (const cleanup of this.cleanups.reverse()) {
      try {
        await cleanup();
      } catch (err) {
        this.errors.push(err);
      }
    }

    if (this.errors.length > 0) throw new TaskGroupError(this.errors);
    if (this.signal.aborted) throw this.signal.reason; // cancelled with no real failure: timeout or outer abort
    return result as T;
  }

  private fail(err: unknown): void {
    // Once the group is cancelled, AbortErrors from siblings are expected noise, not failures.
    if (this.signal.aborted && isCancellation(err)) return;
    this.errors.push(err);
    this.cancel(new CancelledError('task-failed', { cause: err }));
  }

  private cancel(reason: CancelledError): void {
    if (!this.signal.aborted) this.controller.abort(reason);
  }
}
