// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type MissedRunPolicy = 'skip' | 'catch-up'; // L3

/** Passed to every callback. */
export interface RunContext {
  scheduledAt: number; // the time the run was planned for
  runAt: number; // now() when tick() ran it
  skipped: number; // L3: slots skipped by the 'skip' policy (0 otherwise)
}

// L3
export interface RepeatOptions {
  policy?: MissedRunPolicy;
  startDelayMs?: number;
}

export class Scheduler {
  constructor(options: { now: () => number }) {
    throw new Error('TODO: implement Scheduler');
  }

  get pending(): number {
    throw new Error('TODO');
  }

  schedule(fn: (ctx: RunContext) => void, delayMs: number): string {
    throw new Error('TODO');
  }

  tick(): number {
    throw new Error('TODO');
  }

  // L2
  cancel(id: string): boolean {
    throw new Error('TODO');
  }

  reschedule(id: string, delayMs: number): boolean {
    throw new Error('TODO');
  }

  nextDueTime(): number | undefined {
    throw new Error('TODO');
  }

  // L3
  scheduleRepeating(fn: (ctx: RunContext) => void, intervalMs: number, options: RepeatOptions = {}): string {
    throw new Error('TODO');
  }
}
