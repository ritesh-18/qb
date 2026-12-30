// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// ---------- L1 ----------

export class PriorityQueue<T> {
  constructor() {
    throw new Error('TODO: implement PriorityQueue');
  }

  get size(): number {
    throw new Error('TODO');
  }

  /** Lower priority number = served first. Equal priorities come out in insertion order. */
  push(item: T, priority: number): void {
    throw new Error('TODO');
  }

  peek(): T | undefined {
    throw new Error('TODO');
  }

  pop(): T | undefined {
    throw new Error('TODO');
  }
}

// ---------- L2 / L3 ----------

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
  priority?: number; // L2
  maxAttempts?: number; // L2
  delayMs?: number; // L3
  dependsOn?: string[]; // L3
}

export interface JobQueueOptions {
  concurrency?: number; // L2
  maxAttempts?: number; // L2
  agingMs?: number; // L3
  now?: () => number; // L3
}

export type JobHandler<T, R> = (data: T, ctx: { id: string; attempt: number }) => Promise<R>;

export class JobQueue<T, R = unknown> {
  constructor(handler: JobHandler<T, R>, options: JobQueueOptions = {}) {
    throw new Error('TODO: implement JobQueue');
  }

  add(data: T, options: JobOptions = {}): string {
    throw new Error('TODO');
  }

  start(): void {
    throw new Error('TODO');
  }

  get(id: string): JobInfo<T, R> | undefined {
    throw new Error('TODO');
  }

  onIdle(): Promise<void> {
    throw new Error('TODO');
  }

  // L3
  cancel(id: string): boolean {
    throw new Error('TODO');
  }
}
