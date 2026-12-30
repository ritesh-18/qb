// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface Task {
  id: string;
  deps?: string[];
  duration?: number; // L2/L3, default 1
}

export class CycleError extends Error {
  constructor(readonly ids: string[]) {
    super(`dependency cycle among: ${ids.join(', ')}`);
    this.name = 'CycleError';
  }
}

export interface ScheduledTask {
  id: string;
  start: number;
  end: number;
  worker: number;
}

export type TaskStatus = 'succeeded' | 'failed' | 'skipped';

// L1
export function topoOrder(tasks: Task[]): string[] {
  throw new Error('TODO');
}

// L2
export function levels(tasks: Task[]): string[][] {
  throw new Error('TODO');
}

export function simulate(tasks: Task[], opts: { maxWorkers: number }): { makespan: number; schedule: ScheduledTask[] } {
  throw new Error('TODO');
}

// L3
export function criticalPath(tasks: Task[]): { length: number; path: string[] } {
  throw new Error('TODO');
}

export async function runAll(
  tasks: Task[],
  run: (id: string) => Promise<void>,
  opts?: { concurrency?: number },
): Promise<{ status: Record<string, TaskStatus>; errors: Record<string, unknown> }> {
  throw new Error('TODO');
}
