// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type CancelReason = 'task-failed' | 'timeout' | 'parent-cancelled' | 'aborted';

// L2: the abort reason the group's signal carries. L3 adds the other reasons.
export class CancelledError extends Error {
  override name = 'CancelledError';
  constructor(
    readonly reason: CancelReason,
    options?: { cause?: unknown },
  ) {
    super(`task group cancelled: ${reason}`, options);
  }
}

// L2: what run() rejects with when tasks fail
export class TaskGroupError extends AggregateError {
  override name = 'TaskGroupError';
  constructor(errors: unknown[]) {
    super(errors, `${errors.length} task(s) failed`);
  }
}

export type Task<T> = (signal: AbortSignal) => Promise<T> | T;

export interface TaskGroupOptions {
  signal?: AbortSignal; // L3
  timeoutMs?: number; // L3
}

export class TaskGroup {
  static run<T>(body: (group: TaskGroup) => Promise<T> | T, options: TaskGroupOptions = {}): Promise<T> {
    throw new Error('TODO: implement TaskGroup.run');
  }

  get signal(): AbortSignal {
    throw new Error('TODO');
  }

  spawn<T>(task: Task<T>): Promise<T> {
    throw new Error('TODO');
  }

  // L3
  subgroup<T>(body: (group: TaskGroup) => Promise<T> | T, options: { timeoutMs?: number } = {}): Promise<T> {
    throw new Error('TODO');
  }

  // L3
  defer(cleanup: () => void | Promise<void>): void {
    throw new Error('TODO');
  }
}
