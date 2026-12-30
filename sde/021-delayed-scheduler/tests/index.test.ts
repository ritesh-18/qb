import { describe, it, expect, vi } from 'vitest';
import { Scheduler, type RunContext } from '../src/index';

function setup() {
  let t = 0;
  const clock = {
    now: () => t,
    set: (ms: number) => {
      t = ms;
    },
    advance: (ms: number) => {
      t += ms;
    },
  };
  return { clock, s: new Scheduler({ now: clock.now }) };
}

describe('L1 · schedule and tick', () => {
  it('runs a task once it is due, not before', () => {
    const { clock, s } = setup();
    const fn = vi.fn();
    s.schedule(fn, 100);
    clock.advance(99);
    expect(s.tick()).toBe(0);
    clock.advance(1);
    expect(s.tick()).toBe(1);
    expect(fn).toHaveBeenCalledWith({ scheduledAt: 100, runAt: 100, skipped: 0 });
    clock.advance(1000);
    s.tick();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('runs due tasks in due-time order, FIFO for ties', () => {
    const { clock, s } = setup();
    const order: string[] = [];
    s.schedule(() => order.push('c@300'), 300);
    s.schedule(() => order.push('a@100'), 100);
    s.schedule(() => order.push('b1@200'), 200);
    s.schedule(() => order.push('b2@200'), 200);
    clock.advance(500);
    expect(s.tick()).toBe(4);
    expect(order).toEqual(['a@100', 'b1@200', 'b2@200', 'c@300']);
  });

  it('reports a late run with its planned time', () => {
    const { clock, s } = setup();
    const fn = vi.fn();
    s.schedule(fn, 50);
    clock.set(80);
    s.tick();
    expect(fn).toHaveBeenCalledWith({ scheduledAt: 50, runAt: 80, skipped: 0 });
  });

  it('tracks pending tasks and allows a zero delay', () => {
    const { s } = setup();
    s.schedule(() => {}, 0);
    s.schedule(() => {}, 10);
    expect(s.pending).toBe(2);
    expect(s.tick()).toBe(1);
    expect(s.pending).toBe(1);
  });

  it('rejects negative or non-finite delays', () => {
    const { s } = setup();
    expect(() => s.schedule(() => {}, -1)).toThrow(RangeError);
    expect(() => s.schedule(() => {}, Number.NaN)).toThrow(RangeError);
  });
});

describe('L2 · cancel, reschedule, many timers', () => {
  it('a cancelled task never runs', () => {
    const { clock, s } = setup();
    const fn = vi.fn();
    const id = s.schedule(fn, 100);
    expect(s.cancel(id)).toBe(true);
    expect(s.cancel(id)).toBe(false);
    expect(s.pending).toBe(0);
    clock.advance(200);
    expect(s.tick()).toBe(0);
    expect(fn).not.toHaveBeenCalled();
  });

  it('reschedule moves a task (relative to now) and it runs only once', () => {
    const { clock, s } = setup();
    const fn = vi.fn();
    const id = s.schedule(fn, 100);
    clock.advance(50);
    expect(s.reschedule(id, 200)).toBe(true); // now due at 250
    clock.set(100);
    expect(s.tick()).toBe(0);
    clock.set(250);
    expect(s.tick()).toBe(1);
    clock.set(1000);
    s.tick();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(s.reschedule(id, 10)).toBe(false); // already ran
  });

  it('nextDueTime skips cancelled tasks', () => {
    const { s } = setup();
    expect(s.nextDueTime()).toBeUndefined();
    const a = s.schedule(() => {}, 10);
    s.schedule(() => {}, 30);
    expect(s.nextDueTime()).toBe(10);
    s.cancel(a);
    expect(s.nextDueTime()).toBe(30);
  });

  it('a task can cancel another task that is due in the same tick', () => {
    const { clock, s } = setup();
    const victim = vi.fn();
    let victimId = '';
    s.schedule(() => s.cancel(victimId), 10);
    victimId = s.schedule(victim, 20);
    clock.advance(50);
    expect(s.tick()).toBe(1);
    expect(victim).not.toHaveBeenCalled();
  });

  it('handles 100k timers with cancellations quickly', () => {
    const { clock, s } = setup();
    let ran = 0;
    const ids: string[] = [];
    const start = performance.now();
    for (let i = 0; i < 100_000; i++) ids.push(s.schedule(() => ran++, (i * 7919) % 100_000));
    for (let i = 0; i < 100_000; i += 2) s.cancel(ids[i]!);
    clock.advance(100_000);
    s.tick();
    expect(ran).toBe(50_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · repeating tasks, drift and missed runs', () => {
  it('repeats every interval until cancelled', () => {
    const { clock, s } = setup();
    const runs: number[] = [];
    const id = s.scheduleRepeating((ctx) => runs.push(ctx.scheduledAt), 100);
    for (let i = 0; i < 3; i++) {
      clock.advance(100);
      s.tick();
    }
    s.cancel(id);
    clock.advance(100);
    s.tick();
    expect(runs).toEqual([100, 200, 300]);
    expect(s.pending).toBe(0);
  });

  it('plans from the scheduled time, so late ticks do not cause drift', () => {
    const { clock, s } = setup();
    const runs: RunContext[] = [];
    s.scheduleRepeating((ctx) => runs.push(ctx), 100);
    clock.set(105);
    s.tick();
    clock.set(210);
    s.tick();
    clock.set(300); // a drifting timer would plan for 310 here
    s.tick();
    expect(runs.map((r) => r.scheduledAt)).toEqual([100, 200, 300]);
    expect(runs.map((r) => r.runAt)).toEqual([105, 210, 300]);
  });

  it("'skip' runs once for the latest slot and reports how many were skipped", () => {
    const { clock, s } = setup();
    const runs: RunContext[] = [];
    s.scheduleRepeating((ctx) => runs.push(ctx), 100, { policy: 'skip' });
    clock.set(450); // slots 100, 200, 300, 400 are all due
    expect(s.tick()).toBe(1);
    expect(runs).toEqual([{ scheduledAt: 400, runAt: 450, skipped: 3 }]);
    expect(s.nextDueTime()).toBe(500);
  });

  it("'catch-up' runs every missed slot in order", () => {
    const { clock, s } = setup();
    const runs: number[] = [];
    s.scheduleRepeating((ctx) => runs.push(ctx.scheduledAt), 100, { policy: 'catch-up' });
    clock.set(450);
    expect(s.tick()).toBe(4);
    expect(runs).toEqual([100, 200, 300, 400]);
    expect(s.nextDueTime()).toBe(500);
  });

  it('startDelayMs sets the first run, and a task can cancel itself', () => {
    const { clock, s } = setup();
    const runs: number[] = [];
    let id = '';
    id = s.scheduleRepeating(
      (ctx) => {
        runs.push(ctx.scheduledAt);
        if (runs.length === 2) s.cancel(id);
      },
      100,
      { startDelayMs: 0, policy: 'catch-up' },
    );
    clock.set(1000);
    s.tick();
    expect(runs).toEqual([0, 100]);
    expect(() => s.scheduleRepeating(() => {}, 0)).toThrow(RangeError);
  });
});
