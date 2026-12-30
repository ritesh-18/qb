import { describe, it, expect, vi } from 'vitest';
import { pack, buildContext, resolveCitations, type Chunk } from '../src/index';

const words = (t: string) => t.split(/\s+/).filter(Boolean).length;

let n = 0;
function chunk(id: string, score: number, text: string, source = 'doc', start = n * 100, end = start + 50): Chunk {
  n++;
  return { id, source, text, score, start, end };
}

describe('L1 · pack by score into a budget', () => {
  it('takes the highest scores first and reports used tokens', () => {
    const cs = [chunk('a', 0.5, 'one two'), chunk('b', 0.9, 'three four five'), chunk('c', 0.7, 'six')];
    const p = pack(cs, 100, { countTokens: words });
    expect(p.chunks.map((c) => c.id)).toEqual(['b', 'c', 'a']);
    expect(p.usedTokens).toBe(6);
    expect(p.dropped).toEqual([]);
  });

  it('skips a chunk that does not fit and keeps trying smaller ones', () => {
    const cs = [chunk('big', 0.9, 'a b c d e f'), chunk('mid', 0.8, 'a b c'), chunk('small', 0.1, 'a')];
    const p = pack(cs, 4, { countTokens: words });
    expect(p.chunks.map((c) => c.id)).toEqual(['mid', 'small']);
    expect(p.dropped).toEqual(['big']);
    expect(p.usedTokens).toBe(4);
  });

  it('fills the budget exactly (<=) and breaks score ties by id', () => {
    const cs = [chunk('y', 0.5, 'a b'), chunk('x', 0.5, 'a b')];
    const p = pack(cs, 2, { countTokens: words });
    expect(p.chunks.map((c) => c.id)).toEqual(['x']);
  });

  it('handles empty input and a zero budget', () => {
    expect(pack([], 10, { countTokens: words })).toEqual({ chunks: [], usedTokens: 0, dropped: [] });
    expect(pack([chunk('a', 1, 'x')], 0, { countTokens: words }).dropped).toEqual(['a']);
  });

  it('rejects a bad budget and duplicate ids', () => {
    expect(() => pack([], -1, { countTokens: words })).toThrow(RangeError);
    expect(() => pack([chunk('a', 1, 'x'), chunk('a', 2, 'y')], 10, { countTokens: words })).toThrow(/duplicate/);
  });

  it('counts each chunk at most once', () => {
    const count = vi.fn(words);
    pack([chunk('a', 1, 'x y'), chunk('b', 0.5, 'z')], 10, { countTokens: count });
    expect(count).toHaveBeenCalledTimes(2);
  });
});

describe('L2 · dedupe and order by source', () => {
  it('drops a chunk that overlaps a better chunk from the same source', () => {
    const cs = [
      chunk('a1', 0.9, 'alpha beta', 'A', 0, 100),
      chunk('a2', 0.8, 'beta gamma', 'A', 50, 150), // overlaps a1
      chunk('b1', 0.7, 'delta', 'B', 50, 150), // same range, other source: fine
    ];
    const p = pack(cs, 100, { countTokens: words, dedupe: true });
    expect(p.chunks.map((c) => c.id)).toEqual(['a1', 'b1']);
    expect(p.dropped).toEqual(['a2']);
  });

  it('touching ranges do not overlap', () => {
    const cs = [chunk('a1', 0.9, 'x', 'A', 0, 100), chunk('a2', 0.8, 'y', 'A', 100, 200)];
    expect(pack(cs, 100, { countTokens: words, dedupe: true }).chunks).toHaveLength(2);
  });

  it('drops the same text from another source (after normalising whitespace and case)', () => {
    const cs = [chunk('a', 0.9, 'Refunds take 5 days.', 'faq'), chunk('b', 0.8, '  refunds   take 5 days. ', 'policy')];
    const p = pack(cs, 100, { countTokens: words, dedupe: true });
    expect(p.chunks.map((c) => c.id)).toEqual(['a']);
  });

  it('duplicates do not use budget', () => {
    const cs = [chunk('a', 0.9, 'one two', 'A', 0, 10), chunk('dup', 0.8, 'one two', 'B', 0, 10), chunk('c', 0.1, 'three four', 'C', 0, 10)];
    const p = pack(cs, 4, { countTokens: words, dedupe: true });
    expect(p.chunks.map((c) => c.id)).toEqual(['a', 'c']);
  });

  it("order 'source' groups by source (best source first) and sorts by position", () => {
    const cs = [
      chunk('b2', 0.95, 'x', 'B', 300, 350),
      chunk('a1', 0.9, 'x1', 'A', 0, 50),
      chunk('b1', 0.5, 'x2', 'B', 0, 50),
      chunk('a2', 0.4, 'x3', 'A', 100, 150),
    ];
    const p = pack(cs, 100, { countTokens: words, order: 'source' });
    expect(p.chunks.map((c) => c.id)).toEqual(['b1', 'b2', 'a1', 'a2']);
  });
});

describe('L3 · lost-in-the-middle ordering and citations', () => {
  const ranked = () => [
    chunk('r1', 0.9, 'one'),
    chunk('r2', 0.8, 'two'),
    chunk('r3', 0.7, 'three'),
    chunk('r4', 0.6, 'four'),
    chunk('r5', 0.5, 'five'),
  ];

  it("order 'edges' puts the best chunks at the start and end", () => {
    const p = pack(ranked(), 100, { countTokens: words, order: 'edges' });
    expect(p.chunks.map((c) => c.id)).toEqual(['r1', 'r3', 'r5', 'r4', 'r2']);
    expect(pack(ranked().slice(0, 2), 100, { countTokens: words, order: 'edges' }).chunks.map((c) => c.id)).toEqual(['r1', 'r2']);
  });

  it('overheadPerChunk counts against the budget', () => {
    const p = pack(ranked(), 6, { countTokens: words, overheadPerChunk: 2 });
    expect(p.chunks.map((c) => c.id)).toEqual(['r1', 'r2']);
    expect(p.usedTokens).toBe(6);
  });

  it('buildContext numbers chunks in final order and maps numbers to sources', () => {
    const cs = [chunk('a', 0.9, 'Refunds take 5 days.', 'faq.md', 0, 20), chunk('b', 0.8, 'Shipping is free.', 'ship.md', 40, 57)];
    const ctx = buildContext(cs, 100, { countTokens: words, order: 'edges' });
    expect(ctx.text).toBe('[1] Refunds take 5 days.\n\n[2] Shipping is free.');
    expect(ctx.citations).toEqual({
      1: { id: 'a', source: 'faq.md', start: 0, end: 20 },
      2: { id: 'b', source: 'ship.md', start: 40, end: 57 },
    });
    expect(ctx.usedTokens).toBe(7);
  });

  it('buildContext with nothing that fits returns empty text', () => {
    const ctx = buildContext([chunk('a', 1, 'a b c')], 1, { countTokens: words });
    expect(ctx).toEqual({ text: '', citations: {}, usedTokens: 0 });
  });

  it('resolveCitations maps [n] markers to sources and reports unknown numbers', () => {
    const citations = {
      1: { id: 'a', source: 'faq.md', start: 0, end: 1 },
      2: { id: 'b', source: 'ship.md', start: 0, end: 1 },
      3: { id: 'c', source: 'faq.md', start: 5, end: 9 },
    };
    const r = resolveCitations('Refunds take 5 days [3][1]. Free shipping [2]. Also [7] and [3].', citations);
    expect(r.cited.map((c) => c.id)).toEqual(['c', 'a', 'b']);
    expect(r.sources).toEqual(['faq.md', 'ship.md']);
    expect(r.unknown).toEqual([7]);
  });

  it('an answer with no citations cites nothing', () => {
    expect(resolveCitations('No markers here.', {})).toEqual({ cited: [], sources: [], unknown: [] });
  });
});
