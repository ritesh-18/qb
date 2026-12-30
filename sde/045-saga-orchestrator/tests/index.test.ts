import { describe, it, expect, vi, afterEach } from 'vitest';
import { Saga, StepTimeoutError, type SagaState, type SagaStep, type SagaStore } from '../src/index';

interface Ctx {
  log: string[];
  orderId?: string;
}

/** A step that logs "do:name" and, on compensation, "undo:name". */
function step(name: string, opts: { fail?: boolean; failUndo?: boolean; noUndo?: boolean } = {}): SagaStep<Ctx> {
  return {
    name,
    action: async (ctx) => {
      ctx.log.push(`do:${name}`);
      if (opts.fail) throw new Error(`${name} failed`);
    },
    compensate: opts.noUndo
      ? undefined
      : async (ctx) => {
          ctx.log.push(`undo:${name}`);
          if (opts.failUndo) throw new Error(`undo ${name} failed`);
        },
  };
}

class MemoryStore implements SagaStore<Ctx> {
  data = new Map<string, SagaState<Ctx>>();
  saves = 0;
  crashAfterSaves?: number;
  async load(id: string) {
    const s = this.data.get(id);
    return s ? structuredClone(s) : undefined;
  }
  async save(id: string, state: SagaState<Ctx>) {
    this.data.set(id, structuredClone(state));
    this.saves++;
    if (this.crashAfterSaves !== undefined && this.saves >= this.crashAfterSaves) throw new Error('process crashed');
  }
}

afterEach(() => {
  vi.useRealTimers();
});

describe('L1 · run steps in order', () => {
  it('runs every step in order and reports completed', async () => {
    const ctx: Ctx = { log: [] };
    const result = await new Saga([step('reserve'), step('charge'), step('ship')]).run(ctx);
    expect(ctx.log).toEqual(['do:reserve', 'do:charge', 'do:ship']);
    expect(result).toMatchObject({ status: 'completed', completedSteps: ['reserve', 'charge', 'ship'] });
  });

  it('shares one context object between steps', async () => {
    const saga = new Saga<Ctx>([
      { name: 'create', action: async (ctx) => void (ctx.orderId = 'ord-42') },
      { name: 'notify', action: async (ctx) => void ctx.log.push(`sms for ${ctx.orderId}`) },
    ]);
    const ctx: Ctx = { log: [] };
    await saga.run(ctx);
    expect(ctx.log).toEqual(['sms for ord-42']);
  });

  it('an empty saga completes immediately', async () => {
    expect(await new Saga<Ctx>([]).run({ log: [] })).toMatchObject({ status: 'completed', completedSteps: [] });
  });

  it('stops at the first failing step', async () => {
    const ctx: Ctx = { log: [] };
    const result = await new Saga([step('a', { noUndo: true }), step('b', { fail: true }), step('c')]).run(ctx);
    expect(ctx.log).toEqual(['do:a', 'do:b']);
    expect(result.status).not.toBe('completed');
    expect(result.failedStep).toBe('b');
    expect(result.completedSteps).toEqual(['a']);
  });

  it('rejects duplicate step names', () => {
    expect(() => new Saga([step('a'), step('a')])).toThrow(/duplicate/);
  });
});

describe('L2 · compensation', () => {
  it('undoes completed steps in reverse order, but not the failed one', async () => {
    const ctx: Ctx = { log: [] };
    const result = await new Saga([step('reserve'), step('charge'), step('ship', { fail: true })]).run(ctx);
    expect(ctx.log).toEqual(['do:reserve', 'do:charge', 'do:ship', 'undo:charge', 'undo:reserve']);
    expect(result).toMatchObject({
      status: 'compensated',
      failedStep: 'ship',
      completedSteps: ['reserve', 'charge'],
      compensatedSteps: ['charge', 'reserve'],
      compensationFailures: [],
    });
  });

  it('returns the original error', async () => {
    const result = await new Saga([step('a', { fail: true })]).run({ log: [] });
    expect(result.error).toBeInstanceOf(Error);
    expect((result.error as Error).message).toBe('a failed');
  });

  it('skips steps that have no compensation', async () => {
    const ctx: Ctx = { log: [] };
    const result = await new Saga([step('a'), step('email', { noUndo: true }), step('c', { fail: true })]).run(ctx);
    expect(ctx.log).toEqual(['do:a', 'do:email', 'do:c', 'undo:a']);
    expect(result.compensatedSteps).toEqual(['a']);
  });

  it('a failing compensation marks the saga failed but the others still run', async () => {
    const ctx: Ctx = { log: [] };
    const result = await new Saga([step('a'), step('b', { failUndo: true }), step('c', { fail: true })]).run(ctx);
    expect(ctx.log).toEqual(['do:a', 'do:b', 'do:c', 'undo:b', 'undo:a']);
    expect(result).toMatchObject({ status: 'failed', compensationFailures: ['b'], compensatedSteps: ['a'] });
  });
});

describe('L3 · retries, timeouts and resume after a crash', () => {
  it('retries a step with exponential backoff before giving up', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    let calls = 0;
    const flaky: SagaStep<Ctx> = {
      name: 'charge',
      retries: 3,
      action: async () => {
        calls++;
        if (calls < 3) throw new Error('gateway 503');
      },
    };
    const result = await new Saga([flaky], { sleep, backoffMs: 100 }).run({ log: [] });
    expect(result.status).toBe('completed');
    expect(calls).toBe(3);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200]);
  });

  it('compensates once retries are exhausted', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const ctx: Ctx = { log: [] };
    const result = await new Saga([step('a'), { ...step('b', { fail: true }), retries: 2 }], { sleep }).run(ctx);
    expect(ctx.log).toEqual(['do:a', 'do:b', 'do:b', 'do:b', 'undo:a']);
    expect(result.status).toBe('compensated');
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('fails a step that takes longer than timeoutMs', async () => {
    vi.useFakeTimers();
    const ctx: Ctx = { log: [] };
    const hang: SagaStep<Ctx> = { name: 'kyc', timeoutMs: 1000, action: () => new Promise(() => {}) };
    const promise = new Saga([step('a'), hang]).run(ctx);
    await vi.advanceTimersByTimeAsync(1000);
    const result = await promise;
    expect(result.status).toBe('compensated');
    expect(result.failedStep).toBe('kyc');
    expect(result.error).toBeInstanceOf(StepTimeoutError);
    expect(ctx.log).toEqual(['do:a', 'undo:a']);
  });

  it('resumes forward from the last saved step after a crash', async () => {
    const store = new MemoryStore();
    const a = vi.fn(async () => {});
    const steps: SagaStep<Ctx>[] = [{ name: 'a', action: a }, step('b'), step('c')];
    store.crashAfterSaves = 2; // 1: initial state, 2: after step a
    await expect(new Saga(steps, { store }).run({ log: [] }, 'saga-1')).rejects.toThrow(/process crashed/);
    store.crashAfterSaves = undefined;
    const result = await new Saga(steps, { store }).resume('saga-1');
    expect(result).toMatchObject({ status: 'completed', completedSteps: ['a', 'b', 'c'] });
    expect(a).toHaveBeenCalledTimes(1);
    expect(store.data.get('saga-1')!.ctx.log).toEqual(['do:b', 'do:c']);
  });

  it('resumes an interrupted compensation', async () => {
    const store = new MemoryStore();
    const steps = [step('a'), step('b'), step('c', { fail: true })];
    store.crashAfterSaves = 5; // init, a, b, compensating, undo b -> crash
    await expect(new Saga(steps, { store }).run({ log: [] }, 's')).rejects.toThrow(/process crashed/);
    expect(store.data.get('s')!.status).toBe('compensating');
    store.crashAfterSaves = undefined;
    const result = await new Saga(steps, { store }).resume('s');
    expect(result).toMatchObject({ status: 'compensated', failedStep: 'c', compensatedSteps: ['b', 'a'] });
    expect(store.data.get('s')!.ctx.log).toEqual(['do:a', 'do:b', 'do:c', 'undo:b', 'undo:a']);
  });

  it('resuming a finished saga does not re-run anything', async () => {
    const store = new MemoryStore();
    const a = vi.fn(async () => {});
    const saga = new Saga<Ctx>([{ name: 'a', action: a }], { store });
    await saga.run({ log: [] }, 'done');
    expect(await saga.resume('done')).toMatchObject({ status: 'completed', completedSteps: ['a'] });
    expect(a).toHaveBeenCalledTimes(1);
    await expect(saga.resume('nope')).rejects.toThrow(/unknown/);
  });

  it('requires a unique saga id when a store is used', async () => {
    const store = new MemoryStore();
    const saga = new Saga([step('a')], { store });
    await expect(saga.run({ log: [] })).rejects.toThrow(/sagaId/);
    await saga.run({ log: [] }, 'x');
    await expect(saga.run({ log: [] }, 'x')).rejects.toThrow(/exists/);
  });
});
