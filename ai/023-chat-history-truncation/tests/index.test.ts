import { describe, it, expect, vi } from 'vitest';
import {
  BufferMemory,
  TokenWindowMemory,
  SummaryMemory,
  MESSAGE_OVERHEAD,
  SUMMARY_PREFIX,
  type Message,
  type Summarize,
} from '../src/index';

const sys = (content: string): Message => ({ role: 'system', content });
const user = (content: string): Message => ({ role: 'user', content });
const bot = (content: string): Message => ({ role: 'assistant', content });
// 1 token per character, so a message costs content.length + 4.
const chars = (s: string) => s.length;

describe('L1 · keep the last N messages', () => {
  it('keeps everything while under the limit', () => {
    const m = new BufferMemory(3);
    m.add(user('a'));
    m.add(bot('b'));
    expect(m.getMessages()).toEqual([user('a'), bot('b')]);
  });

  it('drops the oldest when over the limit', () => {
    const m = new BufferMemory(2);
    for (const c of ['1', '2', '3', '4']) m.add(user(c));
    expect(m.getMessages()).toEqual([user('3'), user('4')]);
  });

  it('getMessages returns a copy', () => {
    const m = new BufferMemory(2);
    m.add(user('a'));
    m.getMessages().push(user('hacked'));
    expect(m.getMessages()).toEqual([user('a')]);
  });

  it('clear empties the buffer', () => {
    const m = new BufferMemory(2);
    m.add(user('a'));
    m.clear();
    expect(m.getMessages()).toEqual([]);
  });

  it('rejects a limit below 1', () => {
    expect(() => new BufferMemory(0)).toThrow(RangeError);
    expect(() => new BufferMemory(2.5)).toThrow(RangeError);
  });
});

describe('L2 · token-budget window', () => {
  it('cost is tokens + overhead', () => {
    const m = new TokenWindowMemory({ maxTokens: 100, countTokens: chars });
    expect(MESSAGE_OVERHEAD).toBe(4);
    expect(m.cost(user('hello'))).toBe(9);
  });

  it('keeps the newest messages that fit, always keeping system first', () => {
    const m = new TokenWindowMemory({ maxTokens: 5 + 8 + 8, countTokens: chars });
    // costs: S=5, aaaa=8, bbbb=8, cccc=8
    [sys('S'), user('aaaa'), bot('bbbb'), user('cccc')].forEach((x) => m.add(x));
    expect(m.getMessages()).toEqual([sys('S'), bot('bbbb'), user('cccc')]);
    expect(m.totalTokens()).toBe(21);
  });

  it('a system message added later still comes first and is never dropped', () => {
    const m = new TokenWindowMemory({ maxTokens: 9 + 7, countTokens: chars });
    [user('old'), sys('rules'), user('new')].forEach((x) => m.add(x));
    expect(m.getMessages()).toEqual([sys('rules'), user('new')]);
  });

  it('stops at the first message that does not fit, leaving no gap', () => {
    const m = new TokenWindowMemory({ maxTokens: 8 + 5, countTokens: chars });
    // newest 'c' (5) fits, then 'long!!!' (11) does not, so 'a' (5) is dropped too even though it would fit
    [user('a'), bot('long!!!'), user('c')].forEach((x) => m.add(x));
    expect(m.getMessages()).toEqual([user('c')]);
  });

  it('throws when system messages or the latest message cannot fit', () => {
    const a = new TokenWindowMemory({ maxTokens: 5, countTokens: chars });
    a.add(sys('a long system prompt'));
    expect(() => a.getMessages()).toThrow(/budget/);
    const b = new TokenWindowMemory({ maxTokens: 6, countTokens: chars });
    b.add(user('far too long'));
    expect(() => b.getMessages()).toThrow(/budget/);
  });

  it('an empty memory returns []', () => {
    expect(new TokenWindowMemory({ maxTokens: 10, countTokens: chars }).getMessages()).toEqual([]);
  });
});

describe('L3 · summary buffer', () => {
  const fakeSummarize = () =>
    vi.fn<Summarize>(async ({ previousSummary, messages }) =>
      [previousSummary, ...messages.map((m) => m.content)].filter(Boolean).join('+'),
    );

  it('summarizes only the messages that fall out of the window', async () => {
    const summarize = fakeSummarize();
    // budget for messages = 30 - 10 = 20 => two 9-token messages fit
    const m = new SummaryMemory({ maxTokens: 30, summaryReserve: 10, countTokens: chars, summarize });
    ['m1111', 'm2222', 'm3333', 'm4444'].forEach((c) => m.add(user(c)));
    const out = await m.getMessages();
    expect(summarize).toHaveBeenCalledTimes(1);
    expect(summarize.mock.calls[0]![0]).toEqual({ previousSummary: null, messages: [user('m1111'), user('m2222')] });
    expect(out).toEqual([sys(SUMMARY_PREFIX + 'm1111+m2222'), user('m3333'), user('m4444')]);
  });

  it('does not call the LLM when nothing overflows', async () => {
    const summarize = fakeSummarize();
    const m = new SummaryMemory({ maxTokens: 100, summaryReserve: 10, countTokens: chars, summarize });
    m.add(user('hi'));
    expect(await m.getMessages()).toEqual([user('hi')]);
    expect(summarize).not.toHaveBeenCalled();
    expect(m.currentSummary).toBeNull();
  });

  it('is idempotent: calling again does not re-summarize the same messages', async () => {
    const summarize = fakeSummarize();
    const m = new SummaryMemory({ maxTokens: 30, summaryReserve: 10, countTokens: chars, summarize });
    ['m1111', 'm2222', 'm3333'].forEach((c) => m.add(user(c)));
    const first = await m.getMessages();
    const second = await m.getMessages();
    expect(second).toEqual(first);
    expect(m.summaryCalls).toBe(1);
  });

  it('folds new overflow into the previous summary', async () => {
    const summarize = fakeSummarize();
    const m = new SummaryMemory({ maxTokens: 30, summaryReserve: 10, countTokens: chars, summarize });
    ['m1111', 'm2222', 'm3333'].forEach((c) => m.add(user(c)));
    await m.getMessages();
    m.add(user('m4444'));
    const out = await m.getMessages();
    expect(summarize.mock.calls[1]![0]).toEqual({ previousSummary: 'm1111', messages: [user('m2222')] });
    expect(m.currentSummary).toBe('m1111+m2222');
    expect(out).toEqual([sys(SUMMARY_PREFIX + 'm1111+m2222'), user('m3333'), user('m4444')]);
  });

  it('concurrent calls share one summarization', async () => {
    const summarize = fakeSummarize();
    const m = new SummaryMemory({ maxTokens: 30, summaryReserve: 10, countTokens: chars, summarize });
    ['m1111', 'm2222', 'm3333'].forEach((c) => m.add(user(c)));
    const [a, b] = await Promise.all([m.getMessages(), m.getMessages()]);
    expect(a).toEqual(b);
    expect(summarize).toHaveBeenCalledTimes(1);
  });

  it('keeps system messages and loses nothing if the LLM fails', async () => {
    const summarize = vi.fn<Summarize>(async () => {
      throw new Error('llm down');
    });
    const m = new SummaryMemory({ maxTokens: 30, summaryReserve: 10, countTokens: chars, summarize });
    [sys('S'), user('m1111'), user('m2222')].forEach((x) => m.add(x));
    await expect(m.getMessages()).rejects.toThrow(/llm down/);
    summarize.mockImplementation(async ({ messages }) => messages.map((x) => x.content).join('+'));
    expect(await m.getMessages()).toEqual([sys('S'), sys(SUMMARY_PREFIX + 'm1111'), user('m2222')]);
  });

  it('rejects a reserve that leaves no room', () => {
    expect(() => new SummaryMemory({ maxTokens: 10, summaryReserve: 10, countTokens: chars, summarize: fakeSummarize() })).toThrow(RangeError);
  });
});
