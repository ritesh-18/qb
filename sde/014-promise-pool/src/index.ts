// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Task<T> = () => Promise<T>;

// Provided so the tests can check for it. (L3)
export class AbortError extends Error {
  constructor(message = 'The operation was aborted') {
    super(message);
    this.name = 'AbortError';
  }
}

export interface RunPoolOptions {
  stopOnError?: boolean; // L2
}

export function runPool<T>(tasks: Task<T>[], concurrency: number, options: RunPoolOptions = {}): Promise<T[]> {
  throw new Error('TODO: implement runPool');
}

// L2
export function runPoolSettled<T>(tasks: Task<T>[], concurrency: number): Promise<PromiseSettledResult<T>[]> {
  throw new Error('TODO');
}

// L3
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

export class PromisePool<T> {
  constructor(options: PromisePoolOptions) {
    throw new Error('TODO: implement PromisePool');
  }

  get running(): number {
    throw new Error('TODO');
  }

  get pending(): number {
    throw new Error('TODO');
  }

  add(task: Task<T>): Promise<T> {
    throw new Error('TODO');
  }

  pause(): void {
    throw new Error('TODO');
  }

  resume(): void {
    throw new Error('TODO');
  }

  onIdle(): Promise<void> {
    throw new Error('TODO');
  }
}
