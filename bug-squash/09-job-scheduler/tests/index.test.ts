import { describe, expect, it } from 'vitest';
import { deferred, runAt, settle, setup } from './helpers';

describe('scheduling', () => {
  it('runs a job at its start time and then every interval', async () => {
    const { clock, scheduler } = setup();
    const runs: number[] = [];
    scheduler.add({ name: 'ping', intervalMs: 1000, payload: null, handler: async (_p, ctx) => { runs.push(ctx.scheduledFor); } });
    for (const t of [0, 1000, 2000]) await runAt(scheduler, clock, t);
    expect(runs).toEqual([0, 1000, 2000]);
  });

  it('stays on its grid when each run takes a while', async () => {
    const { clock, scheduler } = setup();
    const startedAt: number[] = [];
    scheduler.add({
      name: 'report',
      intervalMs: 1000,
      payload: null,
      handler: async () => {
        startedAt.push(clock.now());
        clock.advance(300); // the job does 300 ms of work
      },
    });
    for (const t of [0, 1000, 2000]) await runAt(scheduler, clock, t);
    expect(startedAt).toEqual([0, 1000, 2000]);
  });

  it('does not run a job before it is due', async () => {
    const { clock, scheduler } = setup();
    let runs = 0;
    scheduler.add({ name: 'later', intervalMs: 1000, startAt: 5000, payload: null, handler: async () => { runs++; } });
    await runAt(scheduler, clock, 4999);
    expect(runs).toBe(0);
    await runAt(scheduler, clock, 5000);
    expect(runs).toBe(1);
  });

  it('stops running a removed job', async () => {
    const { clock, scheduler } = setup();
    let runs = 0;
    scheduler.add({ name: 'temp', intervalMs: 1000, payload: null, handler: async () => { runs++; } });
    await runAt(scheduler, clock, 0);
    expect(scheduler.remove('temp')).toBe(true);
    await runAt(scheduler, clock, 1000);
    expect(runs).toBe(1);
  });

  it('refuses two jobs with the same name', () => {
    const { scheduler } = setup();
    scheduler.add({ name: 'dup', intervalMs: 1000, payload: null, handler: async () => {} });
    expect(() => scheduler.add({ name: 'dup', intervalMs: 1000, payload: null, handler: async () => {} })).toThrow();
  });
});

describe('retries', () => {
  it('retries a failed run and records the number of attempts', async () => {
    const { clock, scheduler, sleeps } = setup();
    let calls = 0;
    scheduler.add({
      name: 'flaky',
      intervalMs: 60_000,
      payload: null,
      retryDelayMs: 100,
      handler: async () => {
        calls++;
        if (calls === 1) throw new Error('connection reset');
      },
    });
    await runAt(scheduler, clock, 0);
    expect(scheduler.history[0]).toMatchObject({ status: 'succeeded', attempts: 2 });
    expect(sleeps).toHaveLength(1);
  });

  it('gives up after maxRetries retries', async () => {
    const { clock, scheduler } = setup();
    let calls = 0;
    scheduler.add({
      name: 'broken',
      intervalMs: 60_000,
      payload: null,
      maxRetries: 2,
      handler: async () => {
        calls++;
        throw new Error('still down');
      },
    });
    await runAt(scheduler, clock, 0);
    expect(calls).toBe(3);
    expect(scheduler.history[0]).toMatchObject({ status: 'failed', attempts: 3, error: 'still down' });
  });

  it('gives every attempt the original payload', async () => {
    const { clock, scheduler } = setup();
    const seen: number[][] = [];
    scheduler.add({
      name: 'batch',
      intervalMs: 60_000,
      payload: { processed: [] as number[] },
      maxRetries: 1,
      handler: async (payload, ctx) => {
        payload.processed.push(ctx.attempt);
        seen.push([...payload.processed]);
        if (ctx.attempt === 1) throw new Error('timeout');
      },
    });
    await runAt(scheduler, clock, 0);
    expect(seen).toEqual([[1], [2]]);
  });

  it('does not let one run change the payload of the next run', async () => {
    const { clock, scheduler } = setup();
    const sizes: number[] = [];
    scheduler.add({
      name: 'digest',
      intervalMs: 1000,
      payload: { ids: ['a'] },
      handler: async (payload) => {
        payload.ids.push('x');
        sizes.push(payload.ids.length);
      },
    });
    await runAt(scheduler, clock, 0);
    await runAt(scheduler, clock, 1000);
    expect(sizes).toEqual([2, 2]);
  });

  it('records the error message of a failed run', async () => {
    const { clock, scheduler } = setup();
    scheduler.add({ name: 'mailer', intervalMs: 1000, payload: null, maxRetries: 1, handler: async () => { throw new Error('SMTP 421'); } });
    await runAt(scheduler, clock, 0);
    expect(scheduler.history[0]).toMatchObject({ job: 'mailer', status: 'failed', error: 'SMTP 421' });
  });
});

describe('concurrency', () => {
  it('never runs more jobs at once than the limit', async () => {
    const { scheduler } = setup(2);
    const gate = deferred();
    let active = 0;
    let maxActive = 0;
    for (const name of ['a', 'b', 'c', 'd']) {
      scheduler.add({
        name,
        intervalMs: 1000,
        payload: null,
        handler: async () => {
          active++;
          maxActive = Math.max(maxActive, active);
          await gate.promise;
          active--;
        },
      });
    }
    scheduler.tick();
    await settle();
    expect(active).toBe(2);
    gate.resolve();
    await scheduler.drain();
    expect(maxActive).toBe(2);
    expect(scheduler.history).toHaveLength(4);
  });

  it('keeps running other jobs after a job fails', async () => {
    const { clock, scheduler } = setup(1);
    let goodRuns = 0;
    scheduler.add({ name: 'bad', intervalMs: 60_000, payload: null, maxRetries: 0, handler: async () => { throw new Error('boom'); } });
    scheduler.add({ name: 'good', intervalMs: 60_000, startAt: 1000, payload: null, handler: async () => { goodRuns++; } });
    clock.set(0);
    scheduler.tick();
    await settle();
    clock.set(1000);
    scheduler.tick();
    await settle();
    expect(goodRuns).toBe(1);
  });
});
