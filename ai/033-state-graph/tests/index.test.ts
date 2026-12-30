import { describe, it, expect, vi } from 'vitest';
import {
  StateGraph,
  START,
  END,
  GraphRecursionError,
  appendReducer,
  MemoryCheckpointer,
} from '../src/index';

type Counter = { n: number; log: string[] };

describe('L1 · nodes and edges over state', () => {
  it('runs nodes in edge order and merges partial updates', async () => {
    const app = new StateGraph<Counter>()
      .addNode('inc', (s) => ({ n: s.n + 1 }))
      .addNode('double', (s) => ({ n: s.n * 2 }))
      .addEdge(START, 'inc')
      .addEdge('inc', 'double')
      .addEdge('double', END)
      .compile();
    expect(await app.invoke({ n: 3, log: ['x'] })).toEqual({ n: 8, log: ['x'] });
  });

  it('supports async nodes and does not mutate the input', async () => {
    const input = { n: 1, log: [] as string[] };
    const app = new StateGraph<Counter>()
      .addNode('a', async (s) => ({ n: s.n + 10 }))
      .addEdge(START, 'a')
      .addEdge('a', END)
      .compile();
    expect((await app.invoke(input)).n).toBe(11);
    expect(input.n).toBe(1);
  });

  it('rejects duplicate nodes, reserved names and a second edge from one node', () => {
    const g = new StateGraph<Counter>().addNode('a', () => ({}));
    expect(() => g.addNode('a', () => ({}))).toThrow(/duplicate/);
    expect(() => g.addNode(END, () => ({}))).toThrow(/reserved/);
    g.addEdge('a', END);
    expect(() => g.addEdge('a', END)).toThrow(/already has/);
  });

  it('compile checks the entry edge and unknown nodes', () => {
    const noEntry = new StateGraph<Counter>().addNode('a', () => ({})).addEdge('a', END);
    expect(() => noEntry.compile()).toThrow(/START/);
    const badTarget = new StateGraph<Counter>().addNode('a', () => ({})).addEdge(START, 'a').addEdge('a', 'ghost');
    expect(() => badTarget.compile()).toThrow(/unknown node "ghost"/);
  });

  it('fails at run time when a node has no outgoing edge', async () => {
    const app = new StateGraph<Counter>().addNode('a', () => ({})).addEdge(START, 'a').compile();
    await expect(app.invoke({ n: 0, log: [] })).rejects.toThrow(/no outgoing edge/);
  });
});

describe('L2 · conditional edges and reducers', () => {
  it('appendReducer concatenates and handles undefined', () => {
    expect(appendReducer([1], [2, 3])).toEqual([1, 2, 3]);
    expect(appendReducer(undefined, ['a'])).toEqual(['a']);
  });

  it('routes with a condition and loops until done', async () => {
    const app = new StateGraph<Counter>({ reducers: { log: appendReducer } })
      .addNode('step', (s) => ({ n: s.n + 1, log: [`step${s.n + 1}`] }))
      .addEdge(START, 'step')
      .addConditionalEdges('step', (s) => (s.n < 3 ? 'again' : 'stop'), { again: 'step', stop: END })
      .compile();
    expect(await app.invoke({ n: 0, log: ['start'] })).toEqual({
      n: 3,
      log: ['start', 'step1', 'step2', 'step3'],
    });
  });

  it('without a path map, the router returns the node name directly', async () => {
    const app = new StateGraph<Counter>()
      .addNode('check', () => ({}))
      .addNode('big', () => ({ log: ['big'] }))
      .addNode('small', () => ({ log: ['small'] }))
      .addEdge(START, 'check')
      .addConditionalEdges('check', (s) => (s.n > 10 ? 'big' : 'small'))
      .addEdge('big', END)
      .addEdge('small', END)
      .compile();
    expect((await app.invoke({ n: 50, log: [] })).log).toEqual(['big']);
    expect((await app.invoke({ n: 1, log: [] })).log).toEqual(['small']);
  });

  it('an unknown router result fails loudly', async () => {
    const app = new StateGraph<Counter>()
      .addNode('a', () => ({}))
      .addEdge(START, 'a')
      .addConditionalEdges('a', () => 'nowhere', { done: END })
      .compile();
    await expect(app.invoke({ n: 0, log: [] })).rejects.toThrow(/unknown node "nowhere"/);
  });

  it('stops an endless loop with GraphRecursionError', async () => {
    const app = new StateGraph<Counter>()
      .addNode('spin', (s) => ({ n: s.n + 1 }))
      .addEdge(START, 'spin')
      .addConditionalEdges('spin', () => 'spin')
      .compile({ maxSteps: 5 });
    await expect(app.invoke({ n: 0, log: [] })).rejects.toThrow(GraphRecursionError);
  });
});

describe('L3 · checkpoints and resume', () => {
  const build = (fail: { on: boolean }) =>
    new StateGraph<Counter>({ reducers: { log: appendReducer } })
      .addNode('a', () => ({ log: ['a'] }))
      .addNode('b', () => {
        if (fail.on) throw new Error('b crashed');
        return { log: ['b'] };
      })
      .addNode('c', () => ({ log: ['c'] }))
      .addEdge(START, 'a')
      .addEdge('a', 'b')
      .addEdge('b', 'c')
      .addEdge('c', END);

  it('saves a checkpoint before the first node and after every node', async () => {
    const app = build({ on: false }).compile({ checkpointer: new MemoryCheckpointer() });
    await app.invoke({ n: 0, log: [] }, { threadId: 't1' });
    const h = app.getHistory('t1');
    expect(h.map((c) => [c.step, c.next])).toEqual([[0, 'a'], [1, 'b'], [2, 'c'], [3, END]]);
    expect(h[1]!.state.log).toEqual(['a']);
  });

  it('resumes after a crash from the last good checkpoint without re-running done nodes', async () => {
    const fail = { on: true };
    const aSpy = vi.fn(() => ({ log: ['a'] }));
    // Same shape as build(), with node a replaced by a spy.
    const app = new StateGraph<Counter>({ reducers: { log: appendReducer } })
      .addNode('a', aSpy)
      .addNode('b', () => {
        if (fail.on) throw new Error('b crashed');
        return { log: ['b'] };
      })
      .addNode('c', () => ({ log: ['c'] }))
      .addEdge(START, 'a')
      .addEdge('a', 'b')
      .addEdge('b', 'c')
      .addEdge('c', END)
      .compile({ checkpointer: new MemoryCheckpointer() });

    await expect(app.invoke({ n: 0, log: [] }, { threadId: 't' })).rejects.toThrow(/b crashed/);
    fail.on = false;
    const out = await app.resume('t');
    expect(out.log).toEqual(['a', 'b', 'c']);
    expect(aSpy).toHaveBeenCalledTimes(1);
  });

  it('resume on a finished thread returns the final state; unknown threads throw', async () => {
    const app = build({ on: false }).compile({ checkpointer: new MemoryCheckpointer() });
    await app.invoke({ n: 0, log: [] }, { threadId: 'done' });
    expect((await app.resume('done')).log).toEqual(['a', 'b', 'c']);
    await expect(app.resume('missing')).rejects.toThrow(/no checkpoint/);
  });

  it('time travel: resume from an earlier step rewrites later history', async () => {
    const app = build({ on: false }).compile({ checkpointer: new MemoryCheckpointer() });
    await app.invoke({ n: 0, log: [] }, { threadId: 't' });
    const out = await app.resume('t', { fromStep: 1 });
    expect(out.log).toEqual(['a', 'b', 'c']);
    expect(app.getHistory('t').map((c) => c.step)).toEqual([0, 1, 2, 3]);
  });

  it('checkpoints are snapshots that later changes cannot alter', async () => {
    const app = build({ on: false }).compile({ checkpointer: new MemoryCheckpointer() });
    await app.invoke({ n: 0, log: [] }, { threadId: 't' });
    app.getHistory('t')[1]!.state.log.push('tampered');
    expect(app.getHistory('t')[1]!.state.log).toEqual(['a']);
  });

  it('threadId without a checkpointer is an error', async () => {
    const app = build({ on: false }).compile();
    await expect(app.invoke({ n: 0, log: [] }, { threadId: 'x' })).rejects.toThrow(/checkpointer/);
  });
});
