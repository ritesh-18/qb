import { describe, it, expect, vi } from 'vitest';
import { ModelRouter, BudgetExceededError, type Rule, type Models, type Tier } from '../src/index';

const RULES: Rule[] = [
  { name: 'code', tier: 'large', when: { keywords: ['stack trace', 'refactor', 'sql'] } },
  { name: 'long', tier: 'medium', when: { minLength: 200 } },
  { name: 'tiny', tier: 'small', when: { maxLength: 20 } },
];

/** Models that answer with fixed confidences and record calls. */
function fakeModels(conf: Record<Tier, number>, calls: Tier[] = []): Models {
  const make = (t: Tier) => async () => {
    calls.push(t);
    return { text: `${t} answer`, confidence: conf[t] };
  };
  return { small: make('small'), medium: make('medium'), large: make('large') };
}

describe('L1 · rule-based routing', () => {
  it('uses the first matching rule', () => {
    const r = new ModelRouter(RULES, 'small');
    expect(r.route('Please refactor this function')).toEqual({ tier: 'large', rule: 'code' });
    expect(r.route('x'.repeat(250))).toEqual({ tier: 'medium', rule: 'long' });
    expect(r.route('hi')).toEqual({ tier: 'small', rule: 'tiny' });
  });

  it('falls back to the default tier when nothing matches', () => {
    const r = new ModelRouter(RULES, 'medium');
    expect(r.route('Tell me something about the moon, please.')).toEqual({ tier: 'medium', rule: null });
  });

  it('keywords are case-insensitive whole words or phrases', () => {
    const r = new ModelRouter(RULES, 'small');
    expect(r.route('Here is my STACK   TRACE: ...').rule).toBe('code');
    expect(r.route('Why is my SQL query slow?').rule).toBe('code');
    // "sql" inside another word must not match
    expect(r.route('What does the word mysqlish mean in this text?').rule).toBeNull();
  });

  it('all conditions of a rule must hold, and length boundaries are inclusive', () => {
    const rules: Rule[] = [{ name: 'mid', tier: 'medium', when: { minLength: 5, maxLength: 10, keywords: ['help'] } }];
    const r = new ModelRouter(rules, 'small');
    expect(r.route('help!').rule).toBe('mid'); // length 5
    expect(r.route('help me!!!').rule).toBe('mid'); // length 10
    expect(r.route('help me now').rule).toBeNull(); // length 11
    expect(r.route('hello you').rule).toBeNull(); // no keyword
  });

  it('a rule with an empty condition matches everything', () => {
    const r = new ModelRouter([{ name: 'all', tier: 'large', when: {} }], 'small');
    expect(r.route('')).toEqual({ tier: 'large', rule: 'all' });
  });
});

describe('L2 · confidence-based escalation', () => {
  it('stops at the routed tier when it is confident enough', async () => {
    const calls: Tier[] = [];
    const r = new ModelRouter([], 'small');
    const res = await r.complete('q', fakeModels({ small: 0.9, medium: 0.9, large: 0.9 }, calls));
    expect(res).toMatchObject({ text: 'small answer', tier: 'small', attempts: ['small'] });
    expect(calls).toEqual(['small']);
  });

  it('escalates one tier at a time until confident', async () => {
    const r = new ModelRouter([], 'small', { minConfidence: 0.7 });
    const res = await r.complete('q', fakeModels({ small: 0.2, medium: 0.7, large: 0.9 }));
    expect(res.tier).toBe('medium'); // 0.7 is enough (inclusive)
    expect(res.attempts).toEqual(['small', 'medium']);
  });

  it('returns the large answer when no tier is confident', async () => {
    const r = new ModelRouter([], 'small');
    const res = await r.complete('q', fakeModels({ small: 0.1, medium: 0.2, large: 0.3 }));
    expect(res).toMatchObject({ tier: 'large', confidence: 0.3, attempts: ['small', 'medium', 'large'] });
  });

  it('starts from the routed tier, never below it', async () => {
    const calls: Tier[] = [];
    const r = new ModelRouter(RULES, 'small');
    await r.complete('refactor this', fakeModels({ small: 1, medium: 1, large: 1 }, calls));
    expect(calls).toEqual(['large']);
  });

  it('a throwing tier escalates; a throwing large tier rejects', async () => {
    const r = new ModelRouter([], 'small');
    const models = fakeModels({ small: 1, medium: 0.9, large: 1 });
    models.small = vi.fn(async () => { throw new Error('small is down'); });
    expect((await r.complete('q', models)).tier).toBe('medium');
    models.large = async () => { throw new Error('large is down'); };
    const r2 = new ModelRouter([], 'large');
    await expect(r2.complete('q', models)).rejects.toThrow(/large is down/);
  });
});

describe('L3 · daily budget', () => {
  const costPerCall = { small: 0.01, medium: 0.1, large: 1 };

  it('tracks spend and cost per completion', async () => {
    const r = new ModelRouter([], 'small', { costPerCall, dailyBudget: 10, now: () => 0 });
    const res = await r.complete('q', fakeModels({ small: 0.1, medium: 0.9, large: 1 }));
    expect(res.cost).toBeCloseTo(0.11);
    expect(r.spentToday()).toBeCloseTo(0.11);
  });

  it('does not escalate past the budget and marks the result budgetLimited', async () => {
    const r = new ModelRouter([], 'small', { costPerCall, dailyBudget: 0.5, now: () => 0 });
    const calls: Tier[] = [];
    const res = await r.complete('q', fakeModels({ small: 0.1, medium: 0.1, large: 1 }, calls));
    expect(calls).toEqual(['small', 'medium']);
    expect(res).toMatchObject({ tier: 'medium', budgetLimited: true });
  });

  it('downgrades the starting tier when it is unaffordable', async () => {
    const r = new ModelRouter(RULES, 'small', { costPerCall, dailyBudget: 0.5, now: () => 0 });
    const res = await r.complete('refactor this', fakeModels({ small: 1, medium: 1, large: 1 }));
    expect(res.tier).toBe('medium');
    expect(res.budgetLimited).toBe(false);
  });

  it('throws BudgetExceededError when even the small tier is unaffordable', async () => {
    const r = new ModelRouter([], 'small', { costPerCall, dailyBudget: 0.02, now: () => 0 });
    const models = fakeModels({ small: 1, medium: 1, large: 1 });
    await r.complete('q', models);
    await r.complete('q', models); // spent 0.02, exactly the budget
    await expect(r.complete('q', models)).rejects.toThrow(BudgetExceededError);
  });

  it('the budget resets at the UTC day boundary', async () => {
    let t = Date.UTC(2026, 0, 1, 23, 59);
    const r = new ModelRouter([], 'small', { costPerCall, dailyBudget: 0.01, now: () => t });
    const models = fakeModels({ small: 1, medium: 1, large: 1 });
    await r.complete('q', models);
    await expect(r.complete('q', models)).rejects.toThrow(BudgetExceededError);
    t = Date.UTC(2026, 0, 2, 0, 0);
    expect(r.spentToday()).toBe(0);
    expect((await r.complete('q', models)).tier).toBe('small');
  });
});
