import { describe, it, expect, vi } from 'vitest';
import {
  Supervisor,
  FINISH,
  MaxTurnsError,
  HandoffLimitError,
  type SharedState,
  type Worker,
  type Router,
} from '../src/index';

/** A router that returns the given decisions in order. */
const scripted = (...names: string[]): Router => {
  let i = 0;
  return vi.fn(async () => names[i++] ?? FINISH);
};

const echo = (name: string): Worker => async () => ({ content: `${name} says hi` });

describe('L1 · route to a worker by the router decision', () => {
  it('runs the chosen workers in turn and stops on FINISH', async () => {
    const sup = new Supervisor({
      workers: { research: echo('research'), writer: echo('writer') },
      router: scripted('research', 'writer', FINISH),
    });
    const res = await sup.run('write a post');
    expect(res.trace).toEqual(['research', 'writer']);
    expect(res.state.messages).toEqual([
      { from: 'research', content: 'research says hi' },
      { from: 'writer', content: 'writer says hi' },
    ]);
    expect(res.state.task).toBe('write a post');
  });

  it('the router and workers see the shared state so far', async () => {
    const router = vi.fn(async (s: SharedState) => (s.messages.length === 0 ? 'a' : FINISH));
    const a = vi.fn(async (s: SharedState) => ({ content: `got ${s.task}`, data: { n: 1 } }));
    const res = await new Supervisor({ workers: { a }, router }).run('t');
    expect(router.mock.calls[1]![0].messages).toEqual([{ from: 'a', content: 'got t' }]);
    expect(res.state.data).toEqual({ n: 1 });
  });

  it('FINISH straight away gives an empty run', async () => {
    const res = await new Supervisor({ workers: { a: echo('a') }, router: scripted(FINISH) }).run('t');
    expect(res).toEqual({ state: { task: 't', messages: [], data: {} }, trace: [], handoffs: 0 });
  });

  it('an unknown worker name fails loudly', async () => {
    const sup = new Supervisor({ workers: { a: echo('a') }, router: scripted('toString') });
    await expect(sup.run('t')).rejects.toThrow(/unknown worker "toString"/);
  });

  it('stops after maxTurns with MaxTurnsError', async () => {
    const sup = new Supervisor({ workers: { a: echo('a') }, router: async () => 'a', maxTurns: 3 });
    await expect(sup.run('t')).rejects.toThrow(MaxTurnsError);
  });

  it('validates its configuration', () => {
    expect(() => new Supervisor({ workers: {}, router: scripted() })).toThrow(/at least one worker/);
    expect(() => new Supervisor({ workers: { FINISH: echo('x') }, router: scripted() })).toThrow(/reserved/);
  });
});

describe('L2 · handoffs with shared state', () => {
  it('a handoff goes straight to the named worker without asking the router', async () => {
    const router = vi.fn(scripted('triage', FINISH));
    const triage: Worker = async () => ({ content: 'billing issue', data: { category: 'billing' }, handoff: 'billing' });
    const billing = vi.fn(async (s: SharedState) => ({ content: `handling ${String(s.data.category)}` }));
    const res = await new Supervisor({ workers: { triage, billing }, router }).run('my card was charged twice');

    expect(res.trace).toEqual(['triage', 'billing']);
    expect(res.handoffs).toBe(1);
    expect(router).toHaveBeenCalledTimes(2);
    expect(res.state.messages.at(-1)).toEqual({ from: 'billing', content: 'handling billing' });
  });

  it('data from later workers overwrites earlier keys', async () => {
    const a: Worker = async () => ({ content: 'a', data: { x: 1, y: 1 }, handoff: 'b' });
    const b: Worker = async () => ({ content: 'b', data: { y: 2 } });
    const res = await new Supervisor({ workers: { a, b }, router: scripted('a', FINISH) }).run('t');
    expect(res.state.data).toEqual({ x: 1, y: 2 });
  });

  it('a worker can hand off to FINISH', async () => {
    const router = vi.fn(scripted('a', 'a', 'a'));
    const a: Worker = async () => ({ content: 'done', handoff: FINISH });
    const res = await new Supervisor({ workers: { a }, router }).run('t');
    expect(res.trace).toEqual(['a']);
    expect(router).toHaveBeenCalledTimes(1);
  });

  it('ping-pong handoffs stop at maxHandoffs', async () => {
    const a: Worker = async () => ({ content: 'a', handoff: 'b' });
    const b: Worker = async () => ({ content: 'b', handoff: 'a' });
    const sup = new Supervisor({ workers: { a, b }, router: scripted('a'), maxHandoffs: 3 });
    const err = await sup.run('t').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HandoffLimitError);
    expect((err as HandoffLimitError).trace).toEqual(['a', 'b', 'a', 'b']);
  });

  it('a handoff to an unknown worker fails', async () => {
    const a: Worker = async () => ({ content: 'a', handoff: 'ghost' });
    await expect(new Supervisor({ workers: { a }, router: scripted('a') }).run('t')).rejects.toThrow(
      /unknown worker "ghost"/,
    );
  });
});

describe('L3 · aggregate results and resolve conflicts', () => {
  const workers: Record<string, Worker> = {
    fast: async () => ({ content: 'price 10', data: { price: 10, currency: 'USD' }, confidence: 0.6 }),
    careful: async () => ({ content: 'price 12', data: { price: 12, currency: 'USD' }, confidence: 0.9 }),
    cheap: async () => ({ content: 'price 10', data: { price: 10 }, confidence: 0.3 }),
    broken: async () => {
      throw new Error('timeout');
    },
  };

  it('runs workers in parallel, combines content in the given order, records errors', async () => {
    const sup = new Supervisor({ workers, router: scripted() });
    const res = await sup.fanOut('price?', ['careful', 'broken', 'fast']);
    expect(res.content).toBe('[careful] price 12\n[fast] price 10');
    expect(res.errors).toEqual([{ worker: 'broken', error: 'timeout' }]);
    expect(res.data.currency).toBe('USD');
  });

  it('highest-confidence (default) picks the most confident value and records the conflict', async () => {
    const sup = new Supervisor({ workers, router: scripted() });
    const res = await sup.fanOut('price?', ['fast', 'careful', 'cheap']);
    expect(res.data.price).toBe(12);
    expect(res.conflicts).toEqual([
      {
        key: 'price',
        chosen: 12,
        candidates: [
          { worker: 'fast', value: 10, confidence: 0.6 },
          { worker: 'careful', value: 12, confidence: 0.9 },
          { worker: 'cheap', value: 10, confidence: 0.3 },
        ],
      },
    ]);
  });

  it('majority picks the most common value; agreeing keys are not conflicts', async () => {
    const sup = new Supervisor({ workers, router: scripted() });
    const res = await sup.fanOut('price?', ['fast', 'careful', 'cheap'], { strategy: 'majority' });
    expect(res.data).toEqual({ price: 10, currency: 'USD' });
    expect(res.conflicts.map((c) => c.key)).toEqual(['price']);
  });

  it('majority ties go to the more confident group; equal objects count as the same value', async () => {
    const sup = new Supervisor({
      workers: {
        a: async () => ({ content: '', data: { tags: ['x'] }, confidence: 0.2 }),
        b: async () => ({ content: '', data: { tags: ['y'] }, confidence: 0.8 }),
        c: async () => ({ content: '', data: { tags: ['x'] } }),
        d: async () => ({ content: '', data: { tags: ['y'] } }),
      },
      router: scripted(),
    });
    const res = await sup.fanOut('t', ['a', 'b', 'c', 'd'], { strategy: 'majority' });
    expect(res.data.tags).toEqual(['y']);
  });

  it('accepts a custom resolver', async () => {
    const sup = new Supervisor({ workers, router: scripted() });
    const resolver = vi.fn((_key: string, cands: { value: unknown }[]) =>
      Math.min(...cands.map((c) => c.value as number)),
    );
    const res = await sup.fanOut('price?', ['careful', 'fast'], { strategy: resolver });
    expect(res.data.price).toBe(10);
    expect(resolver).toHaveBeenCalledTimes(1);
  });

  it('fails when every worker fails or a name is unknown', async () => {
    const sup = new Supervisor({ workers, router: scripted() });
    await expect(sup.fanOut('t', ['broken'])).rejects.toThrow(/all workers failed/);
    await expect(sup.fanOut('t', ['fast', 'nobody'])).rejects.toThrow(/unknown worker "nobody"/);
  });
});
