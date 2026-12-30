import { describe, it, expect } from 'vitest';
import { WorkflowEngine, WorkflowError, MemoryStore, type WorkflowDef, type Ctx } from '../src/index';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

const HOUR = 3_600_000;

// An order flow: charge, wait an hour (cancellation window), then ship.
function orderFlow(version = 1, shipStep = 'ship'): WorkflowDef {
  return {
    id: 'order',
    version,
    start: 'charge',
    steps: {
      charge: { run: (ctx) => void (ctx.charged = true), next: 'cooloff' },
      cooloff: { type: 'wait', ms: HOUR, next: shipStep },
      [shipStep]: { run: (ctx) => void (ctx.shippedBy = `v${version}`), next: null },
    },
  };
}

describe('L1 · steps and transitions', () => {
  it('runs steps in order and returns the final context and path', async () => {
    const engine = new WorkflowEngine();
    engine.define({
      id: 'signup',
      start: 'validate',
      steps: {
        validate: { run: (ctx) => void (ctx.email = String(ctx.email).toLowerCase()), next: 'create' },
        create: { run: async (ctx) => void (ctx.userId = 'u_1'), next: 'welcome' },
        welcome: { run: (ctx) => void (ctx.mailed = true) },
      },
    });
    const input = { email: 'ANA@X.COM' };
    const r = await engine.start('signup', input);
    expect(r.status).toBe('completed');
    expect(r.path).toEqual(['validate', 'create', 'welcome']);
    expect(r.ctx).toEqual({ email: 'ana@x.com', userId: 'u_1', mailed: true });
    expect(input).toEqual({ email: 'ANA@X.COM' }); // the caller's object is not touched
    expect(r.version).toBe(1);
    expect(typeof r.instanceId).toBe('string');
  });

  it('a throwing step fails the run and stops it there', async () => {
    const engine = new WorkflowEngine();
    let reachedLast = false;
    engine.define({
      id: 'w',
      start: 'a',
      steps: {
        a: { run: () => {}, next: 'b' },
        b: { run: async () => { throw new Error('card declined'); }, next: 'c' },
        c: { run: () => void (reachedLast = true) },
      },
    });
    const r = await engine.start('w');
    expect(r).toMatchObject({ status: 'failed', failedStep: 'b', error: 'card declined', path: ['a', 'b'] });
    expect(reachedLast).toBe(false);
  });

  it('awaits async steps one after another', async () => {
    const engine = new WorkflowEngine();
    const log: string[] = [];
    engine.define({
      id: 'w',
      start: 'a',
      steps: {
        a: { run: async () => { await new Promise((r) => setTimeout(r, 2)); log.push('a'); }, next: 'b' },
        b: { run: () => void log.push('b') },
      },
    });
    await engine.start('w');
    expect(log).toEqual(['a', 'b']);
  });

  it('define rejects broken definitions', () => {
    const engine = new WorkflowEngine();
    expect(() => engine.define({ id: 'w', start: 'nope', steps: { a: { run: () => {} } } })).toThrow(WorkflowError);
    expect(() => engine.define({ id: 'w', start: 'a', steps: { a: { run: () => {}, next: 'ghost' } } })).toThrow(/unknown step/);
    engine.define({ id: 'w', start: 'a', steps: { a: { run: () => {} } } });
    expect(() => engine.define({ id: 'w', start: 'a', steps: { a: { run: () => {} } } })).toThrow(/already defined/);
  });

  it('starting an unknown workflow rejects', async () => {
    const engine = new WorkflowEngine();
    await expect(engine.start('missing')).rejects.toThrow(/unknown workflow/);
  });
});

describe('L2 · conditional branches and parallel join', () => {
  function approvalFlow(engine: WorkflowEngine) {
    engine.define({
      id: 'approval',
      start: 'score',
      steps: {
        score: { run: () => {}, next: (ctx) => ((ctx.amount as number) > 1000 ? 'manualReview' : 'autoApprove') },
        manualReview: { run: (ctx) => void (ctx.reviewed = true), next: 'done' },
        autoApprove: { run: () => {}, next: 'done' },
        done: { run: () => {} },
      },
    });
  }

  it('a next function chooses the branch from the context', async () => {
    const engine = new WorkflowEngine();
    approvalFlow(engine);
    expect((await engine.start('approval', { amount: 5000 })).path).toEqual(['score', 'manualReview', 'done']);
    expect((await engine.start('approval', { amount: 10 })).path).toEqual(['score', 'autoApprove', 'done']);
  });

  it('a next function that names an unknown step fails the run', async () => {
    const engine = new WorkflowEngine();
    engine.define({ id: 'w', start: 'a', steps: { a: { run: () => {}, next: () => 'nowhere' } } });
    const r = await engine.start('w');
    expect(r.status).toBe('failed');
    expect(r.error).toMatch(/unknown step/);
  });

  it('parallel branches run at the same time and join before continuing', async () => {
    const engine = new WorkflowEngine();
    const started: string[] = [];
    const gateA = deferred();
    const gateB = deferred();
    engine.define({
      id: 'fanout',
      start: 'both',
      steps: {
        both: { type: 'parallel', branches: ['emailUser', 'notifyWarehouse'], next: 'after' },
        emailUser: { run: async (ctx) => { started.push('email'); await gateA.promise; ctx.emailed = true; } },
        notifyWarehouse: { run: async (ctx) => { started.push('warehouse'); await gateB.promise; ctx.notified = true; } },
        after: { run: (ctx) => void (ctx.sawBoth = ctx.emailed === true && ctx.notified === true) },
      },
    });
    const run = engine.start('fanout');
    await new Promise((r) => setTimeout(r, 1));
    expect(started).toEqual(['email', 'warehouse']); // both running before either finished
    gateB.resolve();
    gateA.resolve();
    const r = await run;
    expect(r.status).toBe('completed');
    expect(r.ctx.sawBoth).toBe(true);
    expect(r.path).toEqual(['both', 'emailUser', 'notifyWarehouse', 'after']);
  });

  it('a failing branch fails the run with that branch as the failed step', async () => {
    const engine = new WorkflowEngine();
    let after = false;
    engine.define({
      id: 'w',
      start: 'p',
      steps: {
        p: { type: 'parallel', branches: ['ok', 'bad'], next: 'after' },
        ok: { run: () => {} },
        bad: { run: () => { throw new Error('warehouse down'); } },
        after: { run: () => void (after = true) },
      },
    });
    expect(await engine.start('w')).toMatchObject({ status: 'failed', failedStep: 'bad', error: 'warehouse down' });
    expect(after).toBe(false);
    expect(() =>
      engine.define({ id: 'x', start: 'p', steps: { p: { type: 'parallel', branches: ['ghost'] } } }),
    ).toThrow(/unknown step/);
  });

  it('loops are allowed, but a runaway loop hits the step limit', async () => {
    const engine = new WorkflowEngine({ maxSteps: 50 });
    engine.define({
      id: 'retry',
      start: 'attempt',
      steps: {
        attempt: { run: (ctx) => void (ctx.tries = ((ctx.tries as number) ?? 0) + 1), next: (ctx) => ((ctx.tries as number) < 3 ? 'attempt' : null) },
      },
    });
    expect((await engine.start('retry')).ctx.tries).toBe(3);
    engine.define({ id: 'forever', start: 'a', steps: { a: { run: () => {}, next: 'a' } } });
    const r = await engine.start('forever');
    expect(r.status).toBe('failed');
    expect(r.error).toMatch(/step limit/);
  });
});

describe('L3 · timers, persistence and versions', () => {
  it('a wait step pauses the run until resumeDue is called after the timer', async () => {
    let now = 0;
    const engine = new WorkflowEngine({ now: () => now });
    engine.define(orderFlow());
    const r = await engine.start('order');
    expect(r).toMatchObject({ status: 'waiting', wakeAt: HOUR, path: ['charge', 'cooloff'] });
    now = HOUR - 1;
    expect(await engine.resumeDue()).toEqual([]);
    now = HOUR;
    const [done] = await engine.resumeDue();
    expect(done).toMatchObject({ instanceId: r.instanceId, status: 'completed', path: ['charge', 'cooloff', 'ship'] });
    expect(done!.ctx).toEqual({ charged: true, shippedBy: 'v1' });
    expect(engine.get(r.instanceId)?.status).toBe('completed');
    expect(await engine.resumeDue()).toEqual([]); // not resumed twice
  });

  it('a fresh engine with the same store resumes after a "restart"', async () => {
    let now = 0;
    const store = new MemoryStore();
    const first = new WorkflowEngine({ store, now: () => now });
    first.define(orderFlow());
    const { instanceId } = await first.start('order', { orderId: 'o_42' });

    const second = new WorkflowEngine({ store, now: () => now }); // the process restarted
    second.define(orderFlow());
    expect(second.get(instanceId)?.status).toBe('waiting');
    now = 2 * HOUR;
    const [r] = await second.resumeDue();
    expect(r).toMatchObject({ instanceId, status: 'completed' });
    expect(r!.ctx).toEqual({ orderId: 'o_42', charged: true, shippedBy: 'v1' });
  });

  it('running instances keep their version; new runs use the latest', async () => {
    let now = 0;
    const engine = new WorkflowEngine({ now: () => now });
    engine.define(orderFlow(1, 'ship'));
    const old = await engine.start('order');
    engine.define(orderFlow(2, 'shipExpress'));
    const fresh = await engine.start('order');
    expect(fresh.version).toBe(2);
    now = HOUR;
    const results = await engine.resumeDue();
    const byId = Object.fromEntries(results.map((r) => [r.instanceId, r]));
    expect(byId[old.instanceId]).toMatchObject({ version: 1, path: ['charge', 'cooloff', 'ship'] });
    expect(byId[fresh.instanceId]).toMatchObject({ version: 2, path: ['charge', 'cooloff', 'shipExpress'] });
  });

  it('resuming without the instance version defined is an error', async () => {
    let now = 0;
    const store = new MemoryStore();
    const first = new WorkflowEngine({ store, now: () => now });
    first.define(orderFlow(1));
    await first.start('order');
    const second = new WorkflowEngine({ store, now: () => now });
    second.define(orderFlow(2, 'shipExpress'));
    now = HOUR;
    await expect(second.resumeDue()).rejects.toThrow(/not defined/);
  });

  it('every step is checkpointed in the store as JSON', async () => {
    const saved: Ctx[] = [];
    const store = new MemoryStore();
    const spy = { save: (id: string, json: string) => { saved.push(JSON.parse(json) as Ctx); store.save(id, json); }, load: (id: string) => store.load(id), ids: () => store.ids() };
    const engine = new WorkflowEngine({ store: spy });
    engine.define({
      id: 'w',
      start: 'a',
      steps: { a: { run: (ctx) => void (ctx.a = 1), next: 'b' }, b: { run: () => { throw new Error('boom'); } } },
    });
    const r = await engine.start('w');
    expect(saved.length).toBeGreaterThanOrEqual(2);
    expect(saved[0]).toMatchObject({ ctx: { a: 1 }, path: ['a'] });
    expect(engine.get(r.instanceId)).toMatchObject({ status: 'failed', failedStep: 'b', error: 'boom' });
    expect(engine.get('nope')).toBeUndefined();
  });
});
