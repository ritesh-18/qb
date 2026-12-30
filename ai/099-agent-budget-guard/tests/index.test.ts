import { describe, it, expect, vi } from 'vitest';
import { KillSwitch, explain, runAgent, type LLMStep, type Observation, type Tool } from '../src/index';

/** A mock LLM that plays back a fixed script, one step per call. */
function script(steps: LLMStep[]) {
  let i = 0;
  return vi.fn(async (_history: Observation[]) => {
    const s = steps[i++];
    if (!s) throw new Error('script exhausted');
    return s;
  });
}
const call = (name: string, tokens = 10, args: Record<string, unknown> = {}): LLMStep => ({ tokens, toolCall: { name, args } });
const final = (text: string, tokens = 10): LLMStep => ({ tokens, final: text });

describe('L1 · max steps and max tokens', () => {
  it('runs tools, feeds observations back, and finishes with the final answer', async () => {
    const llm = script([call('search', 10, { q: 'goa' }), final('Goa is great', 5)]);
    const search = vi.fn<Tool>(async (args) => `results for ${String(args.q)}`);
    const r = await runAgent(llm, { search }, { maxSteps: 5, maxTokens: 100 });
    expect(r).toMatchObject({ reason: 'done', output: 'Goa is great', steps: 2, tokens: 15, cost: 0 });
    expect(search).toHaveBeenCalledWith({ q: 'goa' });
    expect(llm.mock.calls[1]![0]).toEqual([{ tool: 'search', result: 'results for goa' }]);
  });

  it('stops at maxSteps without calling the model again', async () => {
    const llm = script([call('t'), call('t'), call('t'), call('t')]);
    const r = await runAgent(llm, { t: async () => 'ok' }, { maxSteps: 3, maxTokens: 1000 });
    expect(r.reason).toBe('max_steps');
    expect(r.steps).toBe(3);
    expect(llm).toHaveBeenCalledTimes(3);
    expect(r.output).toBeUndefined();
  });

  it('stops when tokens go over maxTokens, even if the step had a final answer', async () => {
    const r1 = await runAgent(script([call('t', 60), final('done', 41)]), { t: async () => 'ok' }, { maxSteps: 10, maxTokens: 100 });
    expect(r1).toMatchObject({ reason: 'max_tokens', tokens: 101, steps: 2 });
    expect(r1.output).toBeUndefined();
    const r2 = await runAgent(script([call('t', 60), final('done', 40)]), { t: async () => 'ok' }, { maxSteps: 10, maxTokens: 100 });
    expect(r2.reason).toBe('done'); // exactly at the budget is fine
  });

  it('an unknown tool or a throwing tool becomes an error observation, not a crash', async () => {
    const llm = script([call('nope'), call('boom'), final('ok')]);
    const r = await runAgent(llm, { boom: async () => { throw new Error('disk full'); } }, { maxSteps: 5, maxTokens: 100 });
    expect(r.reason).toBe('done');
    expect(llm.mock.calls[2]![0]).toEqual([
      { tool: 'nope', result: 'error: unknown tool nope' },
      { tool: 'boom', result: 'error: disk full' },
    ]);
  });

  it('a step with neither an answer nor a tool call stops the run', async () => {
    const r = await runAgent(script([{ tokens: 3 }]), {}, { maxSteps: 5, maxTokens: 100 });
    expect(r.reason).toBe('no_action');
  });

  it('validates limits', async () => {
    await expect(runAgent(script([]), {}, { maxSteps: 0, maxTokens: 10 })).rejects.toThrow(RangeError);
    await expect(runAgent(script([]), {}, { maxSteps: 1, maxTokens: 0 })).rejects.toThrow(RangeError);
  });
});

describe('L2 · per-tool cost and dangerous-tool confirmation', () => {
  it('charges each tool call and stops before a call that would exceed maxCost', async () => {
    const pay = vi.fn<Tool>(async () => 'ok');
    const llm = script([call('web'), call('web'), call('web'), final('x')]);
    const r = await runAgent(llm, { web: pay }, { maxSteps: 10, maxTokens: 1000, toolCosts: { web: 0.4 }, maxCost: 1 });
    expect(r.reason).toBe('max_cost');
    expect(pay).toHaveBeenCalledTimes(2); // the third call was blocked before it ran
    expect(r.cost).toBeCloseTo(0.8);
  });

  it('tools without a listed cost are free, and failed calls are still charged', async () => {
    const llm = script([call('free'), call('flaky'), final('x')]);
    const r = await runAgent(
      llm,
      { free: async () => 'ok', flaky: async () => { throw new Error('timeout'); } },
      { maxSteps: 10, maxTokens: 1000, toolCosts: { flaky: 2 } },
    );
    expect(r.cost).toBe(2);
  });

  it('asks for confirmation before a dangerous tool and runs it only if approved', async () => {
    const del = vi.fn<Tool>(async () => 'deleted');
    const confirm = vi.fn(async () => true);
    const llm = script([call('delete_file', 10, { path: '/tmp/x' }), final('ok')]);
    await runAgent(llm, { delete_file: del }, { maxSteps: 5, maxTokens: 100, dangerousTools: ['delete_file'], confirm });
    expect(confirm).toHaveBeenCalledWith({ name: 'delete_file', args: { path: '/tmp/x' } });
    expect(del).toHaveBeenCalledTimes(1);
  });

  it('a denied call is not run or charged; the agent is told and continues', async () => {
    const del = vi.fn<Tool>(async () => 'deleted');
    const llm = script([call('delete_file'), final('I will not delete it')]);
    const r = await runAgent(llm, { delete_file: del }, {
      maxSteps: 5, maxTokens: 100, dangerousTools: ['delete_file'], toolCosts: { delete_file: 1 }, confirm: async () => false,
    });
    expect(del).not.toHaveBeenCalled();
    expect(r).toMatchObject({ reason: 'done', cost: 0 });
    expect(llm.mock.calls[1]![0]).toEqual([{ tool: 'delete_file', result: 'denied: the user did not confirm this action' }]);
  });

  it('with no confirm function, dangerous tools are always denied', async () => {
    const del = vi.fn<Tool>(async () => 'deleted');
    await runAgent(script([call('rm'), final('ok')]), { rm: del }, { maxSteps: 5, maxTokens: 100, dangerousTools: ['rm'] });
    expect(del).not.toHaveBeenCalled();
  });
});

describe('L3 · kill switch and a trace of why it stopped', () => {
  it('a killed switch stops before the next model call', async () => {
    const ks = new KillSwitch();
    ks.kill('budget review');
    const llm = script([final('x')]);
    const r = await runAgent(llm, {}, { maxSteps: 5, maxTokens: 100, killSwitch: ks });
    expect(llm).not.toHaveBeenCalled();
    expect(r).toMatchObject({ reason: 'killed', steps: 0 });
    expect(ks.reason).toBe('budget review');
  });

  it('a kill during a tool call stops the run at the next check', async () => {
    const ks = new KillSwitch();
    const llm = script([call('slow'), final('never')]);
    const r = await runAgent(llm, { slow: async () => { ks.kill(); return 'done'; } }, { maxSteps: 5, maxTokens: 100, killSwitch: ks });
    expect(r.reason).toBe('killed');
    expect(llm).toHaveBeenCalledTimes(1);
    expect(explain(r)).toBe('Stopped (killed) after 1 step: killed by operator.');
  });

  it('a kill during the model call wins over its final answer', async () => {
    const ks = new KillSwitch();
    const llm = vi.fn(async () => { ks.kill('user pressed stop'); return final('answer'); });
    const r = await runAgent(llm, {}, { maxSteps: 5, maxTokens: 100, killSwitch: ks });
    expect(r.reason).toBe('killed');
    expect(r.output).toBeUndefined();
  });

  it('records a full trace in order, ending with a stop event', async () => {
    const llm = script([call('search', 7), call('rm', 8), final('ok', 5)]);
    const r = await runAgent(llm, { search: async () => 'r', rm: async () => 'x' }, {
      maxSteps: 5, maxTokens: 100, toolCosts: { search: 0.5 }, dangerousTools: ['rm'], confirm: async () => false,
    });
    expect(r.trace).toEqual([
      { type: 'llm', step: 1, tokens: 7, totalTokens: 7 },
      { type: 'tool', step: 1, name: 'search', cost: 0.5, totalCost: 0.5 },
      { type: 'llm', step: 2, tokens: 8, totalTokens: 15 },
      { type: 'denied', step: 2, name: 'rm' },
      { type: 'llm', step: 3, tokens: 5, totalTokens: 20 },
      { type: 'stop', step: 3, reason: 'done', detail: 'final answer' },
    ]);
  });

  it('explain() says exactly why the agent stopped', async () => {
    const tools = { web: async () => 'ok' };
    const tok = await runAgent(script([call('web', 70), call('web', 50)]), tools, { maxSteps: 9, maxTokens: 100 });
    expect(explain(tok)).toBe('Stopped (max_tokens) after 2 steps: used 120 of 100 tokens.');
    const steps = await runAgent(script([call('web'), call('web')]), tools, { maxSteps: 2, maxTokens: 100 });
    expect(explain(steps)).toBe('Stopped (max_steps) after 2 steps: reached maxSteps (2).');
    const cost = await runAgent(script([call('web')]), tools, { maxSteps: 2, maxTokens: 100, toolCosts: { web: 3 }, maxCost: 2 });
    expect(explain(cost)).toBe('Stopped (max_cost) after 1 step: tool "web" costs 3, would bring cost to 3 of 2.');
    const done = await runAgent(script([final('hi', 4)]), tools, { maxSteps: 2, maxTokens: 100 });
    expect(explain(done)).toBe('Finished after 1 step: 4 tokens, cost 0.');
  });

  it('the first kill reason is kept', () => {
    const ks = new KillSwitch();
    expect(ks.killed).toBe(false);
    ks.kill('first');
    ks.kill('second');
    expect(ks.killed).toBe(true);
    expect(ks.reason).toBe('first');
  });
});
