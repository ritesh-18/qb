import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EmbedBatcher, planBatches, type ItemResult } from '../src/index';

// A fake embedding: [length of the text].
const fakeEmbed = () => vi.fn(async (texts: string[]): Promise<ItemResult[]> => texts.map((t) => [t.length]));

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('L1 · batch by size or wait time', () => {
  it('a full batch is sent at once, without waiting', async () => {
    const fn = fakeEmbed();
    const b = new EmbedBatcher({ embedBatch: fn, maxBatchSize: 3, maxWaitMs: 1000 });
    const ps = ['a', 'bb', 'ccc'].map((t) => b.embed(t));
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(['a', 'bb', 'ccc']);
    expect(await Promise.all(ps)).toEqual([[1], [2], [3]]);
  });

  it('a partial batch is sent maxWaitMs after its FIRST item', async () => {
    const fn = fakeEmbed();
    const b = new EmbedBatcher({ embedBatch: fn, maxBatchSize: 10, maxWaitMs: 50 });
    const p1 = b.embed('x');
    await vi.advanceTimersByTimeAsync(40);
    const p2 = b.embed('yy');
    await vi.advanceTimersByTimeAsync(9);
    expect(fn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(fn).toHaveBeenCalledWith(['x', 'yy']);
    expect(await p1).toEqual([1]);
    expect(await p2).toEqual([2]);
  });

  it('items after a sent batch start a new batch and a new timer', async () => {
    const fn = fakeEmbed();
    const b = new EmbedBatcher({ embedBatch: fn, maxBatchSize: 2, maxWaitMs: 50 });
    void b.embed('a'); void b.embed('b'); void b.embed('c');
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(50);
    expect(fn).toHaveBeenNthCalledWith(2, ['c']);
    expect(b.stats()).toEqual({ batches: 2, items: 3 });
  });

  it('flush sends now and waits for results; flushing an empty queue is fine', async () => {
    const fn = fakeEmbed();
    const b = new EmbedBatcher({ embedBatch: fn, maxBatchSize: 10, maxWaitMs: 10_000 });
    await b.flush();
    expect(fn).not.toHaveBeenCalled();
    const p = b.embed('abc');
    await b.flush();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(await p).toEqual([3]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a thrown batch error, or a wrong result count, rejects every item in the batch', async () => {
    const boom = new EmbedBatcher({ embedBatch: async () => { throw new Error('503 overloaded'); }, maxBatchSize: 2, maxWaitMs: 10 });
    const a = boom.embed('a'), c = boom.embed('c');
    await expect(a).rejects.toThrow(/overloaded/);
    await expect(c).rejects.toThrow(/overloaded/);
    const short = new EmbedBatcher({ embedBatch: async () => [[1]], maxBatchSize: 2, maxWaitMs: 10 });
    const x = short.embed('x'), y = short.embed('y');
    await expect(x).rejects.toThrow(/length/);
    await expect(y).rejects.toThrow(/length/);
  });
});

describe('L2 · split by token limit', () => {
  it('planBatches splits greedily by size and by tokens, keeping order', () => {
    expect(planBatches([1, 1, 1, 1, 1], 2)).toEqual([[0, 1], [2, 3], [4]]);
    expect(planBatches([4, 4, 4, 9, 1], 10, 10)).toEqual([[0, 1], [2], [3, 4]]);
    expect(planBatches([10, 10], 5, 10)).toEqual([[0], [1]]); // exactly at the limit fits
    expect(planBatches([], 5, 10)).toEqual([]);
  });

  it('planBatches rejects an item that can never fit', () => {
    expect(() => planBatches([3, 11], 5, 10)).toThrow(RangeError);
  });

  it('reaching the token limit sends at once, split into batches that fit', async () => {
    const fn = fakeEmbed();
    const b = new EmbedBatcher({ embedBatch: fn, maxBatchSize: 100, maxWaitMs: 1000, maxBatchTokens: 10, countTokens: (t) => t.length });
    void b.embed('aaaa'); void b.embed('bbbb');
    expect(fn).not.toHaveBeenCalled(); // 8 tokens: under the limit
    void b.embed('cccc'); // 12 tokens queued
    expect(fn.mock.calls).toEqual([[['aaaa', 'bbbb']], [['cccc']]]);
  });

  it('a single oversized text is rejected without calling the API', async () => {
    const fn = fakeEmbed();
    const b = new EmbedBatcher({ embedBatch: fn, maxBatchSize: 10, maxWaitMs: 10, maxBatchTokens: 5, countTokens: (t) => t.length });
    await expect(b.embed('way too long')).rejects.toThrow(RangeError);
    expect(fn).not.toHaveBeenCalled();
  });

  it('the default token counter is ceil(length / 4)', async () => {
    const fn = fakeEmbed();
    const b = new EmbedBatcher({ embedBatch: fn, maxBatchSize: 10, maxWaitMs: 10, maxBatchTokens: 2 });
    await expect(b.embed('123456789')).rejects.toThrow(RangeError); // 3 tokens
    const p = b.embed('12345678'); // 2 tokens: fills the batch exactly
    expect(fn).toHaveBeenCalledWith(['12345678']);
    expect(await p).toEqual([8]);
  });
});

describe('L3 · per-item errors and retrying only failures', () => {
  it('one failed item rejects alone when there are no retries', async () => {
    const fn = vi.fn(async (texts: string[]): Promise<ItemResult[]> =>
      texts.map((t) => (t === 'bad' ? new Error('content filter') : [t.length])));
    const b = new EmbedBatcher({ embedBatch: fn, maxBatchSize: 3, maxWaitMs: 10 });
    const [a, bad, c] = ['a', 'bad', 'ccc'].map((t) => b.embed(t));
    expect(await a).toEqual([1]);
    await expect(bad).rejects.toThrow(/content filter/);
    expect(await c).toEqual([3]);
  });

  it('retries send only the failed items', async () => {
    let calls = 0;
    const fn = vi.fn(async (texts: string[]): Promise<ItemResult[]> => {
      calls++;
      return texts.map((t) => (t === 'flaky' && calls === 1 ? new Error('timeout') : [t.length]));
    });
    const b = new EmbedBatcher({ embedBatch: fn, maxBatchSize: 3, maxWaitMs: 10, maxRetries: 2 });
    const ps = ['ok', 'flaky', 'fine'].map((t) => b.embed(t));
    expect(await Promise.all(ps)).toEqual([[2], [5], [4]]);
    expect(fn.mock.calls).toEqual([[['ok', 'flaky', 'fine']], [['flaky']]]);
    expect(b.stats()).toEqual({ batches: 2, items: 4 });
  });

  it('successful items resolve before their neighbours finish retrying', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    let calls = 0;
    const fn = async (texts: string[]): Promise<ItemResult[]> => {
      if (++calls === 2) await gate; // the retry is slow
      return texts.map((t) => (t === 'flaky' && calls === 1 ? new Error('x') : [t.length]));
    };
    const b = new EmbedBatcher({ embedBatch: fn, maxBatchSize: 2, maxWaitMs: 10, maxRetries: 1 });
    const ok = b.embed('ok');
    const flaky = b.embed('flaky');
    expect(await ok).toEqual([2]);
    release();
    expect(await flaky).toEqual([5]);
  });

  it('a whole-batch failure retries every item, then rejects with the last error', async () => {
    let calls = 0;
    const fn = vi.fn(async (_texts: string[]): Promise<ItemResult[]> => { throw new Error(`fail #${++calls}`); });
    const b = new EmbedBatcher({ embedBatch: fn, maxBatchSize: 2, maxWaitMs: 10, maxRetries: 2 });
    const a = b.embed('a'), c = b.embed('c');
    await expect(a).rejects.toThrow('fail #3');
    await expect(c).rejects.toThrow('fail #3');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('flush waits for retries to finish', async () => {
    let calls = 0;
    const fn = async (texts: string[]): Promise<ItemResult[]> =>
      texts.map(() => (++calls === 1 ? new Error('once') : [7]));
    const b = new EmbedBatcher({ embedBatch: fn, maxBatchSize: 10, maxWaitMs: 1000, maxRetries: 1 });
    let done = false;
    void b.embed('z').then(() => { done = true; });
    await b.flush();
    await Promise.resolve();
    expect(done).toBe(true);
    expect(b.stats().batches).toBe(2);
  });
});
