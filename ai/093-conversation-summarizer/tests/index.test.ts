import { describe, it, expect, vi } from 'vitest';
import { RollingMemory, type MemoryOptions, type SummarizeInput, type Turn } from '../src/index';

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const u = (content: string, pinned?: boolean): Turn => (pinned ? { role: 'user', content, pinned } : { role: 'user', content });
const a = (content: string): Turn => ({ role: 'assistant', content });

/** Mock LLM: the summary is one token, e.g. "L0[3]" = level 0, made from 3 texts. */
function mockSummarizer() {
  return vi.fn(async ({ texts, level }: SummarizeInput) => `L${level}[${texts.length}]`);
}

function make(over: Partial<MemoryOptions> = {}) {
  const summarize = mockSummarizer();
  const mem = new RollingMemory({ countTokens: words, summarize, maxTokens: 10, keepRecent: 1, ...over });
  return { mem, summarize };
}

describe('L1 · summarize when over the token threshold', () => {
  it('keeps everything while under the limit', async () => {
    const { mem, summarize } = make();
    await mem.add(u('one two three'));
    await mem.add(a('four five six'));
    expect(summarize).not.toHaveBeenCalled();
    expect(mem.tokens()).toBe(6);
    expect(mem.context()).toEqual({ pinned: [], summaries: [], recent: [u('one two three'), a('four five six')] });
  });

  it('summarizes all but the last keepRecent turns once the limit is exceeded', async () => {
    const { mem, summarize } = make();
    await mem.add(u('a b c'));
    await mem.add(a('d e f'));
    await mem.add(u('g h i')); // 9 tokens, still fine
    await mem.add(a('j k l')); // 12 > 10
    expect(summarize).toHaveBeenCalledTimes(1);
    expect(summarize).toHaveBeenCalledWith({ texts: ['user: a b c', 'assistant: d e f', 'user: g h i'], level: 0, pinned: [] });
    const ctx = mem.context();
    expect(ctx.summaries).toEqual([{ level: 0, text: 'L0[3]', turns: 3 }]);
    expect(ctx.recent).toEqual([a('j k l')]);
    expect(mem.tokens()).toBe(1 + 3);
  });

  it('a limit equal to the total does not trigger a summary', async () => {
    const { mem, summarize } = make({ maxTokens: 6 });
    await mem.add(u('a b c'));
    await mem.add(u('d e f'));
    expect(summarize).not.toHaveBeenCalled();
  });

  it('never summarizes the most recent keepRecent turns, even when over the limit', async () => {
    const { mem, summarize } = make({ maxTokens: 2, keepRecent: 2 });
    await mem.add(u('a b c'));
    await mem.add(u('d e f'));
    expect(summarize).not.toHaveBeenCalled();
    await mem.add(u('g h'));
    expect(summarize).toHaveBeenCalledTimes(1);
    expect(mem.context().recent).toEqual([u('d e f'), u('g h')]);
  });

  it('keeps the turns if the summarizer fails', async () => {
    const summarize = vi.fn(async () => {
      throw new Error('llm down');
    });
    const mem = new RollingMemory({ countTokens: words, summarize, maxTokens: 3, keepRecent: 0 });
    await expect(mem.add(u('a b c d'))).rejects.toThrow(/llm down/);
    expect(mem.context().recent).toEqual([u('a b c d')]);
  });

  it('validates options', () => {
    const summarize = mockSummarizer();
    expect(() => new RollingMemory({ countTokens: words, summarize, maxTokens: 0, keepRecent: 1 })).toThrow(RangeError);
    expect(() => new RollingMemory({ countTokens: words, summarize, maxTokens: 5, keepRecent: -1 })).toThrow(RangeError);
  });
});

describe('L2 · summaries of summaries', () => {
  it('merges fanout level-0 summaries into one level-1 summary', async () => {
    const { mem, summarize } = make({ maxTokens: 3, keepRecent: 0, fanout: 3 });
    for (const w of ['a b c d', 'e f g h', 'i j k l']) await mem.add(u(w));
    expect(summarize.mock.calls.map((c) => c[0].level)).toEqual([0, 0, 0, 1]);
    expect(summarize.mock.calls[3]![0].texts).toEqual(['L0[1]', 'L0[1]', 'L0[1]']);
    expect(mem.context().summaries).toEqual([{ level: 1, text: 'L1[3]', turns: 3 }]);
  });

  it('cascades up several levels and keeps oldest-first order', async () => {
    const { mem } = make({ maxTokens: 3, keepRecent: 0, fanout: 2 });
    for (let i = 0; i < 7; i++) await mem.add(u(`t${i} x y z`));
    // 7 leaf summaries with fanout 2 = binary counter 111: one L2, one L1, one L0
    expect(mem.context().summaries.map((s) => [s.level, s.turns])).toEqual([[2, 4], [1, 2], [0, 1]]);
  });

  it('without fanout, summaries are never merged', async () => {
    const { mem } = make({ maxTokens: 3, keepRecent: 0 });
    for (let i = 0; i < 5; i++) await mem.add(u('a b c d'));
    expect(mem.context().summaries.every((s) => s.level === 0)).toBe(true);
    expect(mem.context().summaries).toHaveLength(5);
  });

  it('serializes concurrent adds', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let calls = 0;
    const summarize = vi.fn(async ({ texts, level }: SummarizeInput) => {
      if (calls++ === 0) await gate; // the first summary is slow
      return `L${level}[${texts.length}]`;
    });
    const mem = new RollingMemory({ countTokens: words, summarize, maxTokens: 3, keepRecent: 0 });
    const p1 = mem.add(u('a b c d'));
    const p2 = mem.add(u('e f g h'));
    await Promise.resolve();
    expect(summarize).toHaveBeenCalledTimes(1); // the second add is waiting its turn
    release();
    await Promise.all([p1, p2]);
    expect(summarize.mock.calls.map((c) => c[0].texts)).toEqual([['user: a b c d'], ['user: e f g h']]);
  });

  it('rejects a fanout below 2', () => {
    expect(() => make({ fanout: 1 })).toThrow(RangeError);
  });
});

describe('L3 · pinned facts survive summaries', () => {
  it('pinned turns move into the pinned list instead of the summary', async () => {
    const { mem, summarize } = make({ maxTokens: 6, keepRecent: 1 });
    await mem.add(u('my name is Asha', true));
    await mem.add(a('hello Asha'));
    await mem.add(u('what is RAG')); // 4 + 2 + 3 = 9 > 6
    expect(summarize).toHaveBeenCalledWith({ texts: ['assistant: hello Asha'], level: 0, pinned: ['my name is Asha'] });
    expect(mem.context().pinned).toEqual(['my name is Asha']);
    expect(mem.context().recent).toEqual([u('what is RAG')]);
  });

  it('pin() adds facts that are passed to every summarize call, including merges', async () => {
    const { mem, summarize } = make({ maxTokens: 5, keepRecent: 0, fanout: 2 });
    mem.pin('user prefers TypeScript');
    await mem.add(u('a b c'));
    await mem.add(u('d e f'));
    for (const call of summarize.mock.calls) expect(call[0].pinned).toEqual(['user prefers TypeScript']);
    expect(summarize.mock.calls.map((c) => c[0].level)).toEqual([0, 0, 1]);
  });

  it('pinned facts count toward tokens and are not duplicated', async () => {
    const { mem } = make();
    mem.pin('budget is 500 dollars');
    mem.pin('budget is 500 dollars');
    expect(mem.context().pinned).toEqual(['budget is 500 dollars']);
    expect(mem.tokens()).toBe(4);
  });

  it('unpin removes a fact', () => {
    const { mem } = make();
    mem.pin('x');
    expect(mem.unpin('x')).toBe(true);
    expect(mem.unpin('x')).toBe(false);
    expect(mem.context().pinned).toEqual([]);
  });

  it('enforces maxPinnedTokens; a pinned turn over the cap is summarized normally', async () => {
    const { mem, summarize } = make({ maxTokens: 6, keepRecent: 0, maxPinnedTokens: 3 });
    mem.pin('one two');
    expect(() => mem.pin('three four')).toThrow(/maxPinnedTokens/);
    await mem.add(u('a b c d e', true));
    expect(mem.context().pinned).toEqual(['one two']);
    expect(summarize.mock.calls[0]![0].texts).toEqual(['user: a b c d e']);
  });

  it('a batch made only of pinned turns needs no LLM call', async () => {
    const { mem, summarize } = make({ maxTokens: 3, keepRecent: 0 });
    await mem.add(u('a b c d', true));
    expect(summarize).not.toHaveBeenCalled();
    expect(mem.context()).toEqual({ pinned: ['a b c d'], summaries: [], recent: [] });
  });
});
