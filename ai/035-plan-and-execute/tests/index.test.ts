import { describe, it, expect, vi } from 'vitest';
import {
  planAndExecute,
  validatePlan,
  PlanFailedError,
  type PlanStep,
  type PlannerInput,
} from '../src/index';

const step = (id: string, dependsOn?: string[]): PlanStep =>
  dependsOn ? { id, task: `do ${id}`, dependsOn } : { id, task: `do ${id}` };

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('L1 · planner makes steps, executor runs them', () => {
  it('runs every step in plan order and collects results', async () => {
    const planner = vi.fn(async () => [step('a'), step('b'), step('c')]);
    const executor = vi.fn(async (s: PlanStep) => `${s.id}-done`);
    const res = await planAndExecute({ goal: 'g', planner, executor });
    expect(res).toEqual({ results: { a: 'a-done', b: 'b-done', c: 'c-done' }, order: ['a', 'b', 'c'], replans: 0 });
    expect(planner).toHaveBeenCalledWith({ goal: 'g', completed: {} });
  });

  it('each step sees the results of the steps before it, as a copy', async () => {
    const seen: Record<string, string>[] = [];
    await planAndExecute({
      goal: 'g',
      planner: async () => [step('a'), step('b')],
      executor: async (s, results) => {
        seen.push({ ...results });
        results['injected'] = 'x';
        return s.id.toUpperCase();
      },
    });
    expect(seen).toEqual([{}, { a: 'A' }]);
  });

  it('rejects an empty plan', async () => {
    await expect(
      planAndExecute({ goal: 'g', planner: async () => [], executor: async () => '' }),
    ).rejects.toThrow(/empty plan/);
  });

  it('validatePlan rejects duplicate ids', () => {
    expect(() => validatePlan([step('a'), step('a')])).toThrow(/duplicate/);
    expect(() => validatePlan([step('a'), step('b')])).not.toThrow();
  });
});

describe('L2 · replan on failure', () => {
  it('asks the planner again with the failure and the completed results', async () => {
    const planner = vi
      .fn<(i: PlannerInput) => Promise<PlanStep[]>>()
      .mockResolvedValueOnce([step('search'), step('scrape'), step('write')])
      .mockResolvedValueOnce([step('search'), step('use-cache'), step('write')]);
    const executor = vi.fn(async (s: PlanStep) => {
      if (s.id === 'scrape') throw new Error('403 Forbidden');
      return s.id;
    });
    const res = await planAndExecute({ goal: 'g', planner, executor });

    expect(planner.mock.calls[1]![0]).toEqual({
      goal: 'g',
      completed: { search: 'search' },
      failure: { stepId: 'scrape', error: '403 Forbidden' },
    });
    expect(res.replans).toBe(1);
    expect(res.order).toEqual(['search', 'scrape', 'use-cache', 'write']);
    expect(res.results).toEqual({ search: 'search', 'use-cache': 'use-cache', write: 'write' });
  });

  it('does not re-run steps that already succeeded', async () => {
    const executor = vi.fn(async (s: PlanStep) => {
      if (s.id === 'b' && executor.mock.calls.length < 3) throw new Error('flaky');
      return s.id;
    });
    const planner = vi.fn(async () => [step('a'), step('b')]);
    await planAndExecute({ goal: 'g', planner, executor });
    expect(executor.mock.calls.map((c) => c[0].id)).toEqual(['a', 'b', 'b']);
  });

  it('gives up with PlanFailedError after maxReplans', async () => {
    const planner = vi.fn(async () => [step('x')]);
    const p = planAndExecute({
      goal: 'g',
      planner,
      executor: async () => {
        throw new Error('always broken');
      },
      maxReplans: 2,
    });
    await expect(p).rejects.toThrow(PlanFailedError);
    await expect(p).rejects.toThrow(/always broken/);
    expect(planner).toHaveBeenCalledTimes(3); // first plan + 2 replans
  });

  it('maxReplans 0 fails on the first error, and an empty replan means done', async () => {
    await expect(
      planAndExecute({
        goal: 'g',
        planner: async () => [step('x')],
        executor: async () => {
          throw new Error('no');
        },
        maxReplans: 0,
      }),
    ).rejects.toThrow(/step "x"/);

    const planner = vi
      .fn<(i: PlannerInput) => Promise<PlanStep[]>>()
      .mockResolvedValueOnce([step('a'), step('b')])
      .mockResolvedValueOnce([]);
    const res = await planAndExecute({
      goal: 'g',
      planner,
      executor: async (s) => {
        if (s.id === 'b') throw new Error('skip me');
        return 'ok';
      },
    });
    expect(res.results).toEqual({ a: 'ok' });
  });
});

describe('L3 · parallel steps over a dependency graph', () => {
  it('validatePlan finds unknown dependencies and cycles', () => {
    expect(() => validatePlan([step('a', ['ghost'])])).toThrow(/unknown dependency/);
    expect(() => validatePlan([step('a', ['b']), step('b', ['c']), step('c', ['a'])])).toThrow(/cycle/);
    expect(() => validatePlan([step('a', ['a'])])).toThrow(/cycle/);
    expect(() => validatePlan([step('b', ['a'])], new Set(['a']))).not.toThrow();
  });

  it('with concurrency 1, the first ready step in plan order runs next', async () => {
    const res = await planAndExecute({
      goal: 'g',
      planner: async () => [step('c', ['a']), step('a'), step('b')],
      executor: async (s) => s.id,
    });
    expect(res.order).toEqual(['a', 'c', 'b']);
  });

  it('runs independent steps at the same time, up to the concurrency limit', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const executor = async (s: PlanStep) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await flush();
      inFlight--;
      return s.id;
    };
    const plan = [step('a'), step('b'), step('c'), step('d'), step('e')];
    await planAndExecute({ goal: 'g', planner: async () => plan, executor, concurrency: 3 });
    expect(maxInFlight).toBe(3);
  });

  it('a step starts only after all its dependencies have finished', async () => {
    const events: string[] = [];
    const gates: Record<string, () => void> = {};
    const executor = (s: PlanStep) =>
      new Promise<string>((resolve) => {
        events.push(`start ${s.id}`);
        gates[s.id] = () => {
          events.push(`end ${s.id}`);
          resolve(s.id);
        };
      });
    const run = planAndExecute({
      goal: 'g',
      planner: async () => [step('flights'), step('hotels'), step('summary', ['flights', 'hotels'])],
      executor,
      concurrency: 4,
    });
    await flush();
    expect(events).toEqual(['start flights', 'start hotels']);
    gates['hotels']!();
    await flush();
    expect(events).not.toContain('start summary');
    gates['flights']!();
    await flush();
    expect(events.at(-1)).toBe('start summary');
    gates['summary']!();
    expect((await run).results.summary).toBe('summary');
  });

  it('after a failure, running steps finish and their results are kept for the replan', async () => {
    const planner = vi
      .fn<(i: PlannerInput) => Promise<PlanStep[]>>()
      .mockResolvedValueOnce([step('slow'), step('bad'), step('later', ['slow'])])
      .mockResolvedValueOnce([step('later', ['slow'])]);
    const executor = async (s: PlanStep) => {
      if (s.id === 'bad') throw new Error('boom');
      await flush();
      return s.id;
    };
    const res = await planAndExecute({ goal: 'g', planner, executor, concurrency: 2 });
    expect(planner.mock.calls[1]![0].completed).toEqual({ slow: 'slow' });
    expect(res.results).toEqual({ slow: 'slow', later: 'later' });
  });

  it('rejects a cyclic plan from the planner', async () => {
    await expect(
      planAndExecute({
        goal: 'g',
        planner: async () => [step('a', ['b']), step('b', ['a'])],
        executor: async () => '',
      }),
    ).rejects.toThrow(/cycle/);
  });
});
