import { describe, it, expect, beforeEach } from 'vitest';
import { Tracer } from '../src/index';

const pricing = {
  'gpt-small': { inputPer1M: 0.15, outputPer1M: 0.6 },
  'big-model': { inputPer1M: 3, outputPer1M: 15 },
};

let clock = 0;
const now = () => clock;

describe('L1 · nested spans with timing', () => {
  let tracer: Tracer;
  beforeEach(() => {
    clock = 1000;
    tracer = new Tracer({ now });
  });

  it('a span records start, end and duration from the injected clock', () => {
    const s = tracer.startSpan('chat');
    expect(s.startTime).toBe(1000);
    expect(s.duration).toBeUndefined();
    clock = 1250;
    s.end();
    expect(s.endTime).toBe(1250);
    expect(s.duration).toBe(250);
  });

  it('children link to their parent; ids are sequential', () => {
    const root = tracer.startSpan('rag');
    const child = root.child('retrieve');
    const grand = tracer.startSpan('embed', child);
    expect([root.id, child.id, grand.id]).toEqual(['span-1', 'span-2', 'span-3']);
    expect(root.parentId).toBeNull();
    expect(child.parentId).toBe(root.id);
    expect(grand.parentId).toBe(child.id);
    expect(tracer.spans().map((s) => s.name)).toEqual(['rag', 'retrieve', 'embed']);
  });

  it('ending a span twice throws', () => {
    const s = tracer.startSpan('x');
    s.end();
    expect(() => s.end()).toThrow(/already ended/);
  });

  it('run() ends the span after an async function and returns its value', async () => {
    const result = await tracer.run('llm.call', async (span) => {
      clock += 400;
      return `answer from ${span.name}`;
    });
    expect(result).toBe('answer from llm.call');
    const s = tracer.spans()[0]!;
    expect(s.duration).toBe(400);
    expect(s.status).toBe('ok');
  });

  it('run() with a parent nests the span', async () => {
    const root = tracer.startSpan('agent');
    await tracer.run('tool', () => 42, root);
    expect(tracer.spans()[1]!.parentId).toBe(root.id);
  });
});

describe('L2 · attributes, tokens, cost and errors', () => {
  let tracer: Tracer;
  beforeEach(() => {
    clock = 0;
    tracer = new Tracer({ now, pricing });
  });

  it('stores attributes, and refuses changes after end', () => {
    const s = tracer.startSpan('retrieve');
    s.setAttribute('k', 5).setAttributes({ index: 'docs', hybrid: true });
    expect(s.attributes).toEqual({ k: 5, index: 'docs', hybrid: true });
    s.end();
    expect(() => s.setAttribute('late', 1)).toThrow(/ended/);
  });

  it('recordLLM sets model, tokens and cost in USD', () => {
    const s = tracer.startSpan('generate');
    s.recordLLM({ model: 'big-model', inputTokens: 2000, outputTokens: 500 });
    expect(s.attributes['llm.model']).toBe('big-model');
    expect(s.attributes['llm.input_tokens']).toBe(2000);
    expect(s.attributes['llm.output_tokens']).toBe(500);
    // 2000 * 3/1M + 500 * 15/1M = 0.006 + 0.0075
    expect(s.attributes['llm.cost_usd'] as number).toBeCloseTo(0.0135, 10);
  });

  it('recordLLM fails loudly for an unknown model or bad token counts', () => {
    const s = tracer.startSpan('generate');
    expect(() => s.recordLLM({ model: 'mystery', inputTokens: 1, outputTokens: 1 })).toThrow(/pricing/);
    expect(() => s.recordLLM({ model: 'gpt-small', inputTokens: -1, outputTokens: 1 })).toThrow(RangeError);
  });

  it('run() records an error, marks the span, ends it and rethrows', async () => {
    await expect(
      tracer.run('tool.weather', async () => {
        clock += 30;
        throw new TypeError('city missing');
      }),
    ).rejects.toThrow(/city missing/);
    const s = tracer.spans()[0]!;
    expect(s.status).toBe('error');
    expect(s.attributes['error.type']).toBe('TypeError');
    expect(s.attributes['error.message']).toBe('city missing');
    expect(s.duration).toBe(30);
  });

  it('an error status is not overwritten by end()', () => {
    const s = tracer.startSpan('x');
    s.recordError('timeout');
    s.end();
    expect(s.status).toBe('error');
    expect(s.attributes['error.message']).toBe('timeout');
  });
});

describe('L3 · export the tree and find the slowest path', () => {
  let tracer: Tracer;
  /*
   agent 0..1000
   ├─ plan      0..100
   ├─ retrieve  100..400
   │   ├─ embed   100..150
   │   └─ search  150..400
   └─ generate  400..1000  (big-model 3000 in / 400 out)
       └─ judge   900..1000 (gpt-small 1000 in / 10 out)
  */
  beforeEach(() => {
    clock = 0;
    tracer = new Tracer({ now, pricing });
    const agent = tracer.startSpan('agent');
    const plan = agent.child('plan');
    clock = 100;
    plan.end();
    const retrieve = agent.child('retrieve');
    const embed = retrieve.child('embed');
    clock = 150;
    embed.end();
    const search = retrieve.child('search');
    clock = 400;
    search.end();
    retrieve.end();
    const gen = agent.child('generate');
    gen.recordLLM({ model: 'big-model', inputTokens: 3000, outputTokens: 400 });
    clock = 900;
    const judge = gen.child('judge');
    judge.recordLLM({ model: 'gpt-small', inputTokens: 1000, outputTokens: 10 });
    clock = 1000;
    judge.end();
    gen.end();
    agent.end();
  });

  it('exportTree nests children in start order', () => {
    const [root] = tracer.exportTree();
    expect(root!.name).toBe('agent');
    expect(root!.duration).toBe(1000);
    expect(root!.children.map((c) => c.name)).toEqual(['plan', 'retrieve', 'generate']);
    expect(root!.children[1]!.children.map((c) => c.name)).toEqual(['embed', 'search']);
    expect(root!.children[2]!.attributes['llm.model']).toBe('big-model');
  });

  it('slowestPath follows the longest child at each level', () => {
    expect(tracer.slowestPath('span-1')).toEqual(['agent', 'generate', 'judge']);
    expect(tracer.slowestPath('span-3')).toEqual(['retrieve', 'search']);
    expect(() => tracer.slowestPath('span-99')).toThrow(/unknown span/);
  });

  it('selfTime subtracts children, and parallel children are not double counted', () => {
    expect(tracer.selfTime('span-1')).toBe(0); // children cover 0..1000
    expect(tracer.selfTime('span-6')).toBe(500); // generate 600 minus judge 100

    clock = 0;
    const t2 = new Tracer({ now });
    const root = t2.startSpan('parallel tools');
    const a = root.child('a');
    const b = root.child('b');
    clock = 300;
    a.end();
    clock = 500;
    b.end();
    clock = 800;
    root.end();
    expect(t2.selfTime(root.id)).toBe(300); // 800 - union(0..500)
  });

  it('totals add up tokens and cost over a subtree', () => {
    const all = tracer.totals('span-1');
    expect(all.inputTokens).toBe(4000);
    expect(all.outputTokens).toBe(410);
    // big: 3000*3/1M + 400*15/1M = 0.015 ; small: 1000*0.15/1M + 10*0.6/1M = 0.000156
    expect(all.costUsd).toBeCloseTo(0.015156, 10);
    expect(tracer.totals('span-3')).toEqual({ inputTokens: 0, outputTokens: 0, costUsd: 0 });
  });

  it('open spans export with a null duration and cannot be analysed', () => {
    const open = tracer.startSpan('still running');
    const roots = tracer.exportTree();
    expect(roots.map((r) => r.name)).toEqual(['agent', 'still running']);
    expect(roots[1]!.duration).toBeNull();
    expect(() => tracer.slowestPath(open.id)).toThrow(/open/);
  });
});
