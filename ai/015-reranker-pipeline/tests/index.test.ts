import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Reranker, type Candidate, type Scorer } from '../src/index';

// Score = number in the text, so tests can reason about order easily.
const numScorer: Scorer = async (_q, texts) => texts.map((t) => Number(t.replace(/\D/g, '')));
const docs = (...nums: number[]): Candidate[] => nums.map((n, i) => ({ id: `d${i}`, text: `doc ${n}` }));
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe('L1 · rerank with an injected scorer', () => {
  it('sorts candidates by score, highest first, and attaches the score', async () => {
    const r = new Reranker(numScorer);
    const out = await r.rerank('q', docs(5, 9, 1));
    expect(ids(out)).toEqual(['d1', 'd0', 'd2']);
    expect(out[0]).toEqual({ id: 'd1', text: 'doc 9', score: 9 });
  });

  it('passes the query and all texts to the scorer', async () => {
    const scorer = vi.fn(numScorer);
    await new Reranker(scorer).rerank('what is rag', docs(1, 2));
    expect(scorer).toHaveBeenCalledTimes(1);
    expect(scorer).toHaveBeenCalledWith('what is rag', ['doc 1', 'doc 2']);
  });

  it('keeps the original order for equal scores, and applies topN', async () => {
    const r = new Reranker(async (_q, t) => t.map(() => 0.5));
    expect(ids(await r.rerank('q', docs(1, 2, 3)))).toEqual(['d0', 'd1', 'd2']);
    expect(ids(await new Reranker(numScorer).rerank('q', docs(3, 1, 2), 2))).toEqual(['d0', 'd2']);
  });

  it('returns [] for no candidates without calling the scorer', async () => {
    const scorer = vi.fn(numScorer);
    expect(await new Reranker(scorer).rerank('q', [])).toEqual([]);
    expect(scorer).not.toHaveBeenCalled();
  });

  it('rejects when the scorer returns the wrong number of scores', async () => {
    const r = new Reranker(async () => [1]);
    await expect(r.rerank('q', docs(1, 2))).rejects.toThrow(/length/);
  });

  it('rejects a bad topN', async () => {
    await expect(new Reranker(numScorer).rerank('q', docs(1), 0)).rejects.toThrow(RangeError);
  });
});

describe('L2 · batching and concurrency', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  function slowScorer() {
    let inFlight = 0;
    const stats = { calls: [] as number[], maxInFlight: 0 };
    const scorer: Scorer = async (q, texts) => {
      stats.calls.push(texts.length);
      inFlight++;
      stats.maxInFlight = Math.max(stats.maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 10));
      inFlight--;
      return numScorer(q, texts);
    };
    return { scorer, stats };
  }

  it('splits candidates into batches of at most maxBatch', async () => {
    const { scorer, stats } = slowScorer();
    const p = new Reranker(scorer, { maxBatch: 3 }).rerank('q', docs(1, 2, 3, 4, 5, 6, 7));
    await vi.advanceTimersByTimeAsync(100);
    const out = await p;
    expect(stats.calls).toEqual([3, 3, 1]);
    expect(ids(out)).toEqual(['d6', 'd5', 'd4', 'd3', 'd2', 'd1', 'd0']);
  });

  it('never runs more than `concurrency` scorer calls at once', async () => {
    const { scorer, stats } = slowScorer();
    const p = new Reranker(scorer, { maxBatch: 1, concurrency: 2 }).rerank('q', docs(1, 2, 3, 4, 5));
    await vi.advanceTimersByTimeAsync(100);
    await p;
    expect(stats.calls).toHaveLength(5);
    expect(stats.maxInFlight).toBe(2);
  });

  it('does run batches in parallel up to the limit', async () => {
    const { scorer, stats } = slowScorer();
    const p = new Reranker(scorer, { maxBatch: 1, concurrency: 4 }).rerank('q', docs(1, 2, 3, 4));
    await vi.advanceTimersByTimeAsync(10); // one "round" of 10 ms is enough if all four run together
    await p;
    expect(stats.maxInFlight).toBe(4);
  });

  it('rejects if any batch fails, and stops starting new batches', async () => {
    const scorer = vi.fn<Scorer>(async (_q, texts) => {
      if (texts[0] === 'doc 2') throw new Error('scorer down');
      return texts.map(() => 1);
    });
    const r = new Reranker(scorer, { maxBatch: 1, concurrency: 1 });
    await expect(r.rerank('q', docs(1, 2, 3, 4))).rejects.toThrow(/scorer down/);
    expect(scorer).toHaveBeenCalledTimes(2);
  });

  it('validates maxBatch and concurrency', () => {
    expect(() => new Reranker(numScorer, { maxBatch: 0 })).toThrow(RangeError);
    expect(() => new Reranker(numScorer, { concurrency: 1.5 })).toThrow(RangeError);
  });
});

describe('L3 · score cache and timeout fallback', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('caches scores per (query, text) and sends only uncached texts', async () => {
    const scorer = vi.fn(numScorer);
    const r = new Reranker(scorer);
    await r.rerank('q', docs(1, 2));
    await r.rerank('q', docs(2, 3));
    expect(scorer).toHaveBeenLastCalledWith('q', ['doc 3']);
    expect(r.cacheStats()).toEqual({ hits: 1, misses: 3 });
    await r.rerank('other query', docs(1));
    expect(scorer).toHaveBeenLastCalledWith('other query', ['doc 1']); // different query, different key
  });

  it('scores duplicate texts in one request only once', async () => {
    const scorer = vi.fn(numScorer);
    const out = await new Reranker(scorer).rerank('q', [{ id: 'a', text: 'doc 4' }, { id: 'b', text: 'doc 4' }]);
    expect(scorer).toHaveBeenCalledWith('q', ['doc 4']);
    expect(out.map((x) => x.score)).toEqual([4, 4]);
  });

  it('a fully cached request does not call the scorer at all', async () => {
    const scorer = vi.fn(numScorer);
    const r = new Reranker(scorer);
    await r.rerank('q', docs(1, 2));
    await r.rerank('q', docs(2, 1));
    expect(scorer).toHaveBeenCalledTimes(1);
  });

  it('rerankWithFallback returns the reranked list when the scorer is fast enough', async () => {
    const res = await new Reranker(numScorer, { timeoutMs: 50 }).rerankWithFallback('q', docs(1, 3));
    expect(res.fallback).toBe(false);
    expect(ids(res.items)).toEqual(['d1', 'd0']);
  });

  it('on timeout, falls back to the original order with null scores', async () => {
    vi.useFakeTimers();
    const r = new Reranker(() => new Promise<number[]>(() => {}), { timeoutMs: 200 });
    const p = r.rerankWithFallback('q', docs(1, 3, 2), 2);
    await vi.advanceTimersByTimeAsync(200);
    expect(await p).toEqual({
      items: [{ id: 'd0', text: 'doc 1', score: null }, { id: 'd1', text: 'doc 3', score: null }],
      fallback: true,
      reason: 'timeout',
    });
  });

  it('on scorer error, falls back with reason "error"', async () => {
    const r = new Reranker(async () => { throw new Error('500'); });
    const res = await r.rerankWithFallback('q', docs(1, 2));
    expect(res.fallback).toBe(true);
    expect(res.reason).toBe('error');
    expect(ids(res.items)).toEqual(['d0', 'd1']);
  });

  it('batches that finished before a timeout are cached for next time', async () => {
    vi.useFakeTimers();
    let hang = true;
    const scorer = vi.fn<Scorer>((q, texts) =>
      hang && texts[0] === 'doc 3' ? new Promise<number[]>(() => {}) : numScorer(q, texts),
    );
    const r = new Reranker(scorer, { maxBatch: 2, concurrency: 1, timeoutMs: 100 });
    const p = r.rerankWithFallback('q', docs(1, 2, 3, 4));
    await vi.advanceTimersByTimeAsync(100);
    expect((await p).reason).toBe('timeout');

    hang = false;
    const second = await r.rerankWithFallback('q', docs(1, 2, 3, 4));
    expect(second.fallback).toBe(false);
    expect(scorer).toHaveBeenLastCalledWith('q', ['doc 3', 'doc 4']); // doc 1 and doc 2 came from the cache
  });
});
