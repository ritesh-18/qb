import { ManualClock, Scheduler } from '../src/index';

export function setup(concurrency = 2) {
  const clock = new ManualClock(0);
  const sleeps: number[] = [];
  const scheduler = new Scheduler({
    clock,
    concurrency,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
  });
  return { clock, sleeps, scheduler };
}

/** Moves the clock to `t`, starts whatever is due and waits for it to finish. */
export async function runAt(scheduler: Scheduler, clock: ManualClock, t: number): Promise<void> {
  clock.set(t);
  scheduler.tick();
  await scheduler.drain();
}

/** Lets pending promise callbacks run without waiting for jobs to finish. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
}

export function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
