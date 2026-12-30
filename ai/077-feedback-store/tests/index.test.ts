import { describe, it, expect, beforeEach } from 'vitest';
import { FeedbackStore, normalizeInput, type ResponseRecord } from '../src/index';

let clock = 0;
const now = () => clock;

const resp = (id: string, promptVersion: string, input = `question ${id}`, output = `answer ${id}`): ResponseRecord => ({
  id,
  promptVersion,
  input,
  output,
});

describe('L1 · record thumbs up and down', () => {
  let store: FeedbackStore;
  beforeEach(() => {
    clock = 0;
    store = new FeedbackStore({ now });
    store.registerResponse(resp('r1', 'v1'));
  });

  it('counts votes per response', () => {
    store.record({ responseId: 'r1', userId: 'a', rating: 'up' });
    store.record({ responseId: 'r1', userId: 'b', rating: 'down' });
    store.record({ responseId: 'r1', userId: 'c', rating: 'up' });
    expect(store.counts('r1')).toEqual({ up: 2, down: 1 });
  });

  it('a user changing their vote replaces the old one', () => {
    store.record({ responseId: 'r1', userId: 'a', rating: 'up' });
    store.record({ responseId: 'r1', userId: 'a', rating: 'up' });
    store.record({ responseId: 'r1', userId: 'a', rating: 'down' });
    expect(store.counts('r1')).toEqual({ up: 0, down: 1 });
  });

  it('a response with no votes has zero counts', () => {
    expect(store.counts('r1')).toEqual({ up: 0, down: 0 });
  });

  it('rejects unknown responses, duplicates and bad ratings', () => {
    expect(() => store.record({ responseId: 'nope', userId: 'a', rating: 'up' })).toThrow(/unknown response/);
    expect(() => store.counts('nope')).toThrow(/unknown response/);
    expect(() => store.registerResponse(resp('r1', 'v2'))).toThrow(/already registered/);
    expect(() => store.record({ responseId: 'r1', userId: 'a', rating: 'meh' as never })).toThrow(TypeError);
  });
});

describe('L2 · aggregate by prompt version', () => {
  let store: FeedbackStore;
  beforeEach(() => {
    clock = 0;
    store = new FeedbackStore({ now });
    for (const [id, v] of [['a', 'v2'], ['b', 'v1'], ['c', 'v1'], ['d', 'v3']] as const) store.registerResponse(resp(id, v));
  });

  it('sums votes and computes approval per version, sorted by version', () => {
    store.record({ responseId: 'b', userId: 'u1', rating: 'up' });
    store.record({ responseId: 'b', userId: 'u2', rating: 'up' });
    store.record({ responseId: 'c', userId: 'u1', rating: 'down' });
    store.record({ responseId: 'c', userId: 'u3', rating: 'up' });
    store.record({ responseId: 'a', userId: 'u1', rating: 'down' });
    expect(store.byPromptVersion()).toEqual([
      { promptVersion: 'v1', responses: 2, up: 3, down: 1, approvalRate: 0.75 },
      { promptVersion: 'v2', responses: 1, up: 0, down: 1, approvalRate: 0 },
      { promptVersion: 'v3', responses: 1, up: 0, down: 0, approvalRate: null },
    ]);
  });

  it('since filters votes by the time they were cast', () => {
    clock = 100;
    store.record({ responseId: 'b', userId: 'u1', rating: 'down' });
    clock = 200;
    store.record({ responseId: 'b', userId: 'u2', rating: 'up' });
    const v1 = store.byPromptVersion({ since: 150 }).find((s) => s.promptVersion === 'v1')!;
    expect(v1).toMatchObject({ up: 1, down: 0, approvalRate: 1, responses: 2 });
  });

  it('a changed vote takes the time of the change', () => {
    clock = 100;
    store.record({ responseId: 'b', userId: 'u1', rating: 'up' });
    clock = 300;
    store.record({ responseId: 'b', userId: 'u1', rating: 'down' });
    const v1 = store.byPromptVersion({ since: 200 }).find((s) => s.promptVersion === 'v1')!;
    expect(v1).toMatchObject({ up: 0, down: 1 });
  });

  it('an empty store gives an empty list', () => {
    expect(new FeedbackStore({ now }).byPromptVersion()).toEqual([]);
  });
});

describe('L3 · eval cases from negative feedback', () => {
  let store: FeedbackStore;
  const down = (responseId: string, userId: string, comment?: string) =>
    store.record({ responseId, userId, rating: 'down', comment });
  beforeEach(() => {
    clock = 0;
    store = new FeedbackStore({ now });
  });

  it('normalizeInput ignores case, extra spaces and trailing punctuation', () => {
    expect(normalizeInput('  What is   GST?? ')).toBe('what is gst');
    expect(normalizeInput('what is gst')).toBe('what is gst');
    expect(normalizeInput('')).toBe('');
  });

  it('creates a case only for net-negative responses', () => {
    store.registerResponse(resp('bad', 'v1', 'Refund policy?', 'We never refund.'));
    store.registerResponse(resp('mixed', 'v1', 'Shipping time?', '2 days'));
    store.registerResponse(resp('good', 'v1', 'Store hours?', '9 to 5'));
    down('bad', 'u1', 'wrong, refunds within 30 days');
    down('mixed', 'u1');
    store.record({ responseId: 'mixed', userId: 'u2', rating: 'up' });
    store.record({ responseId: 'good', userId: 'u1', rating: 'up' });
    const cases = store.createEvalCases();
    expect(cases).toHaveLength(1);
    expect(cases[0]).toMatchObject({
      input: 'Refund policy?',
      badOutputs: ['We never refund.'],
      comments: ['wrong, refunds within 30 days'],
      promptVersions: ['v1'],
      responseIds: ['bad'],
      downvotes: 1,
    });
    expect(cases[0]!.id).toMatch(/^case-[0-9a-f]{12}$/);
  });

  it('dedupes the same question across responses and prompt versions', () => {
    store.registerResponse(resp('r1', 'v2', 'What is GST?', 'A tax on income.'));
    store.registerResponse(resp('r2', 'v1', 'what is  gst', 'A tax on income.'));
    store.registerResponse(resp('r3', 'v2', 'What is GST!', 'A customs duty.'));
    down('r1', 'u1', 'wrong');
    down('r2', 'u2', 'wrong');
    down('r2', 'u3', '  ');
    down('r3', 'u4', 'still wrong');
    const [c, ...rest] = store.createEvalCases();
    expect(rest).toEqual([]);
    expect(c!.input).toBe('What is GST?'); // first one seen
    expect(c!.downvotes).toBe(4);
    expect(c!.badOutputs).toEqual(['A tax on income.', 'A customs duty.']);
    expect(c!.comments).toEqual(['wrong', 'still wrong']);
    expect(c!.promptVersions).toEqual(['v1', 'v2']);
  });

  it('createEvalCases only returns new cases; evalCases has current counts', () => {
    store.registerResponse(resp('r1', 'v1', 'Q one', 'x'));
    store.registerResponse(resp('r2', 'v1', 'Q one.', 'y'));
    store.registerResponse(resp('r3', 'v1', 'Q two', 'z'));
    down('r1', 'u1');
    expect(store.createEvalCases()).toHaveLength(1);
    down('r2', 'u1');
    expect(store.createEvalCases()).toEqual([]); // same question: not new
    down('r3', 'u1');
    const fresh = store.createEvalCases();
    expect(fresh.map((c) => c.input)).toEqual(['Q two']);
    const all = store.evalCases();
    expect(all.map((c) => [c.input, c.downvotes])).toEqual([
      ['Q one', 2],
      ['Q two', 1],
    ]);
  });

  it('the case id is stable for the same normalized input', () => {
    store.registerResponse(resp('r1', 'v1', 'Hello there?', 'x'));
    down('r1', 'u1');
    const other = new FeedbackStore({ now });
    other.registerResponse(resp('z', 'v9', 'hello   THERE', 'y'));
    other.record({ responseId: 'z', userId: 'q', rating: 'down' });
    expect(store.evalCases()[0]!.id).toBe(other.evalCases()[0]!.id);
  });
});
