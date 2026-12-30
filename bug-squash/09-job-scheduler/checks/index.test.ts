import { describe, expect, it } from 'vitest';
import { deferred, runAt, settle, setup } from '../tests/helpers';

describe('checks: job scheduler', () => {
  it('does not pile up runs of a job that is waiting for a free slot', async () => {
    const { clock, scheduler } = setup(1);
    const gate = deferred();
    let syncRuns = 0;
    scheduler.add({ name: 'nightly-report', intervalMs: 60_000, payload: null, handler: () => gate.promise });
    scheduler.add({ name: 'sync', intervalMs: 1000, startAt: 1000, payload: null, handler: async () => { syncRuns++; } });

    for (const t of [0, 1000, 2000, 3000]) {
      clock.set(t);
      scheduler.tick();
      await settle();
    }
    gate.resolve();
    await scheduler.drain();
    expect(syncRuns).toBe(1);
  });

  it('waits base, 2 x base, 4 x base between retries', async () => {
    const { clock, scheduler, sleeps } = setup();
    scheduler.add({ name: 'x', intervalMs: 60_000, payload: null, maxRetries: 3, retryDelayMs: 100, handler: async () => { throw new Error('no'); } });
    await runAt(scheduler, clock, 0);
    expect(sleeps).toEqual([100, 200, 400]);
  });

  it('makes exactly one attempt when maxRetries is 0', async () => {
    const { clock, scheduler } = setup();
    let calls = 0;
    scheduler.add({ name: 'once', intervalMs: 60_000, payload: null, maxRetries: 0, handler: async () => { calls++; throw new Error('nope'); } });
    await runAt(scheduler, clock, 0);
    expect(calls).toBe(1);
    expect(scheduler.history[0]).toMatchObject({ status: 'failed', attempts: 1, error: 'nope' });
  });

  it('frees both slots after two failures', async () => {
    const { clock, scheduler } = setup(2);
    let ran = false;
    scheduler.add({ name: 'f1', intervalMs: 60_000, payload: null, maxRetries: 0, handler: async () => { throw new Error('1'); } });
    scheduler.add({ name: 'f2', intervalMs: 60_000, payload: null, maxRetries: 0, handler: async () => { throw new Error('2'); } });
    scheduler.add({ name: 'ok', intervalMs: 60_000, startAt: 500, payload: null, handler: async () => { ran = true; } });
    clock.set(0);
    scheduler.tick();
    await settle();
    clock.set(500);
    scheduler.tick();
    await settle();
    expect(ran).toBe(true);
  });

  it('schedules the next run from the planned time, not the finish time', async () => {
    const { clock, scheduler } = setup();
    scheduler.add({ name: 'slow', intervalMs: 1000, payload: null, handler: async () => { clock.advance(400); } });
    await runAt(scheduler, clock, 0);
    expect(scheduler.nextRunAt('slow')).toBe(1000);
  });
});
