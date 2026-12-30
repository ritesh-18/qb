import { describe, it, expect } from 'vitest';
import { EventEmitter, getEventListeners } from 'node:events';
import { RequestContext, NoContextError, RequestRuntime, type LogEntry } from '../src/index';

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

type Ctx = { requestId: string; user?: string };

function runtime(ids: string[] = ['r1', 'r2', 'r3']) {
  const logs: LogEntry[] = [];
  let i = 0;
  const rt = new RequestRuntime({ sink: (e) => logs.push(e), newId: () => ids[i++] ?? `id${i}` });
  return { rt, logs };
}

describe('L1 · run and get across awaits', () => {
  it('get() returns the context inside run, also after awaits, and undefined outside', async () => {
    const ctx = new RequestContext<Ctx>();
    expect(ctx.get()).toBeUndefined();
    const seen = await ctx.run({ requestId: 'a' }, async () => {
      const before = ctx.get()?.requestId;
      await Promise.resolve();
      await new Promise((r) => setImmediate(r));
      return [before, ctx.get()?.requestId];
    });
    expect(seen).toEqual(['a', 'a']);
    expect(ctx.get()).toBeUndefined();
  });

  it('run returns whatever fn returns', async () => {
    const ctx = new RequestContext<Ctx>();
    expect(ctx.run({ requestId: 'x' }, () => 41 + 1)).toBe(42);
    await expect(ctx.run({ requestId: 'x' }, async () => 'async')).resolves.toBe('async');
  });

  it('keeps concurrent requests apart, whatever order they resume in', async () => {
    const ctx = new RequestContext<Ctx>();
    const gateA = deferred();
    const gateB = deferred();
    const handler = async (gate: Promise<void>) => {
      await gate;
      return ctx.get()?.requestId;
    };
    const a = ctx.run({ requestId: 'A' }, () => handler(gateA.promise));
    const b = ctx.run({ requestId: 'B' }, () => handler(gateB.promise));
    gateB.resolve(); // B resumes first
    expect(await b).toBe('B');
    gateA.resolve();
    expect(await a).toBe('A');
  });

  it('require() throws NoContextError outside run', () => {
    const ctx = new RequestContext<Ctx>();
    expect(() => ctx.require()).toThrow(NoContextError);
    expect(ctx.run({ requestId: 'z' }, () => ctx.require().requestId)).toBe('z');
  });

  it('two RequestContext instances do not see each other', () => {
    const a = new RequestContext<Ctx>();
    const b = new RequestContext<Ctx>();
    a.run({ requestId: 'only-a' }, () => {
      expect(a.get()?.requestId).toBe('only-a');
      expect(b.get()).toBeUndefined();
    });
  });
});

describe('L2 · timers, promise chains, emitters, nesting', () => {
  it('survives setTimeout, setImmediate, queueMicrotask and .then chains', async () => {
    const ctx = new RequestContext<Ctx>();
    const seen = await ctx.run({ requestId: 'T' }, () => {
      const out: (string | undefined)[] = [];
      const id = () => ctx.get()?.requestId;
      return Promise.all([
        new Promise<void>((r) => setTimeout(() => (out.push(id()), r()), 1)),
        new Promise<void>((r) => setImmediate(() => (out.push(id()), r()))),
        new Promise<void>((r) => queueMicrotask(() => (out.push(id()), r()))),
        Promise.resolve(1)
          .then((x) => x + 1)
          .then(() => void out.push(id())),
      ]).then(() => out);
    });
    expect(seen).toHaveLength(4);
    expect(new Set(seen)).toEqual(new Set(['T']));
  });

  it('a nested run overrides the context, and the outer one comes back afterwards', async () => {
    const ctx = new RequestContext<Ctx>();
    const log: (string | undefined)[] = [];
    await ctx.run({ requestId: 'outer' }, async () => {
      await ctx.run({ requestId: 'inner' }, async () => {
        await Promise.resolve();
        log.push(ctx.get()?.requestId);
      });
      log.push(ctx.get()?.requestId);
    });
    expect(log).toEqual(['inner', 'outer']);
  });

  it('fork copies the context with a patch and never mutates the parent', () => {
    const ctx = new RequestContext<Ctx>();
    const parent: Ctx = { requestId: 'p', user: 'asha' };
    ctx.run(parent, () => {
      const inChild = ctx.fork({ user: 'ravi' }, () => ctx.get());
      expect(inChild).toEqual({ requestId: 'p', user: 'ravi' });
      expect(ctx.get()).toBe(parent);
    });
    expect(parent.user).toBe('asha');
    expect(() => ctx.fork({ user: 'x' }, () => 1)).toThrow(NoContextError);
  });

  it('an EventEmitter listener sees the emitter caller context, unless it is bound', () => {
    const ctx = new RequestContext<Ctx>();
    const bus = new EventEmitter();
    const raw: (string | undefined)[] = [];
    const bound: (string | undefined)[] = [];
    ctx.run({ requestId: 'subscriber' }, () => {
      bus.on('evt', () => raw.push(ctx.get()?.requestId));
      bus.on('evt', ctx.bind(() => bound.push(ctx.get()?.requestId)));
    });
    ctx.run({ requestId: 'publisher' }, () => bus.emit('evt'));
    bus.emit('evt');
    expect(raw).toEqual(['publisher', undefined]);
    expect(bound).toEqual(['subscriber', 'subscriber']);
  });

  it('bind outside any context binds to "no context"', () => {
    const ctx = new RequestContext<Ctx>();
    const fn = ctx.bind(() => ctx.get());
    expect(ctx.run({ requestId: 'r' }, fn)).toBeUndefined();
  });
});

describe('L3 · correlation-id logging and cancellation', () => {
  it('log() adds the request id inside handle, across awaits, and not outside', async () => {
    const { rt, logs } = runtime();
    rt.log('info', 'boot');
    await rt.handle(async () => {
      rt.log('info', 'start', { path: '/orders' });
      await new Promise((r) => setImmediate(r));
      rt.log('warn', 'slow');
    });
    expect(logs).toEqual([
      { level: 'info', msg: 'boot' },
      { level: 'info', msg: 'start', path: '/orders', requestId: 'r1' },
      { level: 'warn', msg: 'slow', requestId: 'r1' },
    ]);
    expect('requestId' in logs[0]!).toBe(false);
  });

  it('handle uses newId or the given id, tracks active requests, and rejects duplicates', async () => {
    const { rt } = runtime(['gen-1']);
    const gate = deferred();
    const p1 = rt.handle(async () => {
      await gate.promise;
      return rt.current()?.requestId;
    });
    const p2 = rt.handle(() => rt.current()?.requestId, { requestId: 'given' });
    expect(await p2).toBe('given');
    expect(rt.activeRequests).toBe(1);
    await expect(rt.handle(() => 1, { requestId: 'gen-1' })).rejects.toThrow(/already active/);
    gate.resolve();
    expect(await p1).toBe('gen-1');
    expect(rt.activeRequests).toBe(0);
  });

  it('cancel aborts only that request, and returns false for unknown ids', async () => {
    const { rt } = runtime();
    const gate = deferred();
    const signals: AbortSignal[] = [];
    const work = () =>
      rt.handle(async () => {
        signals.push(rt.current()!.signal);
        await gate.promise;
      });
    const a = work();
    const b = work();
    expect(rt.cancel('r1', new Error('client went away'))).toBe(true);
    expect(signals[0]!.aborted).toBe(true);
    expect((signals[0]!.reason as Error).message).toBe('client went away');
    expect(signals[1]!.aborted).toBe(false);
    expect(rt.cancel('nope')).toBe(false);
    gate.resolve();
    await Promise.all([a, b]);
    expect(rt.cancel('r2')).toBe(false); // finished requests can't be cancelled
  });

  it('child tasks keep the request id and are cancelled with their request', async () => {
    const { rt, logs } = runtime();
    let childSignal: AbortSignal | undefined;
    let grandchildSignal: AbortSignal | undefined;
    const gate = deferred();
    const p = rt.handle(() =>
      rt.child(async (signal) => {
        childSignal = signal;
        rt.log('debug', 'in child');
        await rt.child(async (inner) => {
          grandchildSignal = inner;
          expect(rt.current()!.signal).toBe(inner);
          await gate.promise;
        });
      }),
    );
    await new Promise((r) => setImmediate(r));
    rt.cancel('r1', 'shutdown');
    expect(childSignal!.aborted).toBe(true);
    expect(childSignal!.reason).toBe('shutdown');
    expect(grandchildSignal!.reason).toBe('shutdown');
    gate.resolve();
    await p;
    expect(logs).toEqual([{ level: 'debug', msg: 'in child', requestId: 'r1' }]);
  });

  it('a child started after cancellation starts aborted', async () => {
    const { rt } = runtime();
    const aborted = await rt.handle(async () => {
      rt.cancel('r1');
      return rt.child((signal) => signal.aborted);
    });
    expect(aborted).toBe(true);
  });

  it('removes its abort listener when a child finishes', async () => {
    const { rt } = runtime();
    await rt.handle(async () => {
      const parentSignal = rt.current()!.signal;
      for (let i = 0; i < 50; i++) await rt.child(async () => i);
      expect(getEventListeners(parentSignal, 'abort')).toHaveLength(0);
    });
  });

  it('child outside a request rejects with NoContextError', async () => {
    const { rt } = runtime();
    await expect(rt.child(async () => 1)).rejects.toThrow(NoContextError);
  });
});
