import { describe, it, expect } from 'vitest';
import { topoOrder, levels, simulate, criticalPath, runAll, CycleError, type Task } from '../src/index';

// A small CI pipeline. Durations in minutes.
const pipeline = (): Task[] => [
  { id: 'install', duration: 2 },
  { id: 'lint', deps: ['install'], duration: 1 },
  { id: 'build', deps: ['install'], duration: 3 },
  { id: 'test', deps: ['build'], duration: 2 },
  { id: 'deploy', deps: ['lint', 'test'], duration: 1 },
];

describe('L1 · topological order', () => {
  it('orders a pipeline so every task comes after its dependencies', () => {
    expect(topoOrder(pipeline())).toEqual(['install', 'lint', 'build', 'test', 'deploy']);
  });

  it('breaks ties by input order, even when inputs are listed after dependents', () => {
    const order = topoOrder([
      { id: 'c', deps: ['a'] },
      { id: 'b' },
      { id: 'a' },
    ]);
    expect(order).toEqual(['b', 'a', 'c']);
    expect(topoOrder([])).toEqual([]);
  });

  it('throws CycleError listing the tasks stuck in the cycle', () => {
    try {
      topoOrder([{ id: 'ok' }, { id: 'a', deps: ['b'] }, { id: 'b', deps: ['a'] }, { id: 'after', deps: ['a'] }]);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(CycleError);
      expect((e as CycleError).ids).toEqual(['a', 'b', 'after']);
    }
    expect(() => topoOrder([{ id: 'x', deps: ['x'] }])).toThrow(CycleError);
  });

  it('rejects unknown dependencies and duplicate ids', () => {
    expect(() => topoOrder([{ id: 'a', deps: ['ghost'] }])).toThrow(/unknown dependency/);
    expect(() => topoOrder([{ id: 'a' }, { id: 'a' }])).toThrow(/duplicate/);
  });
});

describe('L2 · levels and simulated workers', () => {
  it('groups tasks by the longest chain before them', () => {
    expect(levels(pipeline())).toEqual([['install'], ['lint', 'build'], ['test'], ['deploy']]);
  });

  it('one worker runs everything back to back', () => {
    const { makespan, schedule } = simulate(pipeline(), { maxWorkers: 1 });
    expect(makespan).toBe(9);
    expect(schedule.map((s) => [s.id, s.start, s.end])).toEqual([
      ['install', 0, 2],
      ['lint', 2, 3],
      ['build', 3, 6],
      ['test', 6, 8],
      ['deploy', 8, 9],
    ]);
  });

  it('two workers overlap independent tasks and use the lowest free worker', () => {
    const { makespan, schedule } = simulate(pipeline(), { maxWorkers: 2 });
    expect(makespan).toBe(8);
    const byId = Object.fromEntries(schedule.map((s) => [s.id, s]));
    expect(byId.lint).toMatchObject({ start: 2, end: 3, worker: 0 });
    expect(byId.build).toMatchObject({ start: 2, end: 5, worker: 1 });
    expect(byId.test).toMatchObject({ start: 5, end: 7, worker: 0 });
    expect(byId.deploy).toMatchObject({ start: 7, end: 8 });
  });

  it('never runs more than maxWorkers tasks at once', () => {
    const tasks = Array.from({ length: 7 }, (_, i) => ({ id: `t${i}`, duration: 1 }));
    const { makespan, schedule } = simulate(tasks, { maxWorkers: 3 });
    expect(makespan).toBe(3);
    for (let t = 0; t < 3; t++) {
      expect(schedule.filter((s) => s.start <= t && t < s.end).length).toBeLessThanOrEqual(3);
    }
    expect(() => simulate(tasks, { maxWorkers: 0 })).toThrow(RangeError);
  });

  it('simulate reports cycles too', () => {
    expect(() => simulate([{ id: 'a', deps: ['a'] }], { maxWorkers: 2 })).toThrow(CycleError);
  });
});

describe('L3 · critical path and failure propagation', () => {
  it('finds the longest chain by total duration', () => {
    expect(criticalPath(pipeline())).toEqual({ length: 8, path: ['install', 'build', 'test', 'deploy'] });
    expect(criticalPath([])).toEqual({ length: 0, path: [] });
    expect(criticalPath([{ id: 'solo', duration: 4 }])).toEqual({ length: 4, path: ['solo'] });
  });

  it('the critical path equals the makespan with unlimited workers', () => {
    const tasks = pipeline();
    expect(simulate(tasks, { maxWorkers: 100 }).makespan).toBe(criticalPath(tasks).length);
  });

  it('runAll runs every task after its dependencies', async () => {
    const calls: string[] = [];
    const result = await runAll(pipeline(), async (id) => {
      calls.push(id);
    }, { concurrency: 1 });
    expect(calls).toEqual(['install', 'lint', 'build', 'test', 'deploy']);
    expect(Object.values(result.status).every((s) => s === 'succeeded')).toBe(true);
  });

  it('a failure skips everything downstream but independent work continues', async () => {
    const calls: string[] = [];
    const boom = new Error('build broke');
    const tasks: Task[] = [...pipeline(), { id: 'docs', deps: ['install'] }];
    const { status, errors } = await runAll(tasks, async (id) => {
      calls.push(id);
      if (id === 'build') throw boom;
    });
    expect(status).toEqual({
      install: 'succeeded',
      lint: 'succeeded',
      build: 'failed',
      test: 'skipped',
      deploy: 'skipped',
      docs: 'succeeded',
    });
    expect(errors.build).toBe(boom);
    expect(calls).not.toContain('test');
    expect(calls).not.toContain('deploy');
  });

  it('respects the concurrency limit', async () => {
    let active = 0;
    let peak = 0;
    const tasks = Array.from({ length: 10 }, (_, i) => ({ id: `t${i}` }));
    const { status } = await runAll(tasks, async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 1));
      active--;
    }, { concurrency: 3 });
    expect(peak).toBe(3);
    expect(Object.keys(status)).toHaveLength(10);
  });

  it('a synchronous throw inside run counts as a failure', async () => {
    const { status } = await runAll([{ id: 'a' }, { id: 'b', deps: ['a'] }], (() => {
      throw new Error('sync');
    }) as unknown as (id: string) => Promise<void>);
    expect(status).toEqual({ a: 'failed', b: 'skipped' });
  });
});
