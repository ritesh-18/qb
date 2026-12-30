import { describe, it, expect, vi } from 'vitest';
import { chunkByChars, chunkByTokens, chunkSpans, chunkDocument, chunksForRange, chunkId } from '../src/index';

// One token per word: easy to reason about.
const wc = (t: string) => t.split(/\s+/).filter(Boolean).length;

describe('L1 · chunk by characters with overlap', () => {
  it('slides a window of `size` by `size - overlap`', () => {
    expect(chunkByChars('abcdefghij', 4, 2)).toEqual(['abcd', 'cdef', 'efgh', 'ghij']);
  });

  it('without overlap, chunks tile the text and the last one may be short', () => {
    expect(chunkByChars('abcde', 4, 0)).toEqual(['abcd', 'e']);
    expect(chunkByChars('abcdefgh', 4, 0)).toEqual(['abcd', 'efgh']);
  });

  it('does not emit a trailing chunk that is pure overlap', () => {
    expect(chunkByChars('abcdef', 4, 2)).toEqual(['abcd', 'cdef']);
    expect(chunkByChars('abc', 10, 5)).toEqual(['abc']);
  });

  it('empty text gives no chunks', () => {
    expect(chunkByChars('', 4, 1)).toEqual([]);
  });

  it('counts code points, so emoji are never split', () => {
    expect(chunkByChars('👋👋👋', 2, 0)).toEqual(['👋👋', '👋']);
  });

  it('rejects bad size and overlap', () => {
    expect(() => chunkByChars('abc', 0, 0)).toThrow(RangeError);
    expect(() => chunkByChars('abc', 4, 4)).toThrow(RangeError);
    expect(() => chunkByChars('abc', 4, -1)).toThrow(RangeError);
  });
});

describe('L2 · chunk by tokens without splitting words', () => {
  it('packs whole words up to maxTokens and overlaps by overlapTokens', () => {
    expect(chunkByTokens('a b c d e f g h', { maxTokens: 3, overlapTokens: 1, countTokens: wc })).toEqual([
      'a b c', 'c d e', 'e f g', 'g h',
    ]);
  });

  it('no overlap tiles the words', () => {
    expect(chunkByTokens('a b c d e', { maxTokens: 2, overlapTokens: 0, countTokens: wc })).toEqual([
      'a b', 'c d', 'e',
    ]);
  });

  it('keeps the original whitespace inside a chunk', () => {
    expect(chunkByTokens('a  b\nc d', { maxTokens: 3, overlapTokens: 0, countTokens: wc })).toEqual(['a  b\nc', 'd']);
  });

  it('uses the injected counter (here: characters) and never cuts a word', () => {
    const chars = (t: string) => t.length;
    const out = chunkByTokens('hello big world', { maxTokens: 9, overlapTokens: 0, countTokens: chars });
    expect(out).toEqual(['hello big', 'world']);
  });

  it('a word bigger than maxTokens becomes its own chunk', () => {
    const chars = (t: string) => t.length;
    expect(chunkByTokens('hi supercalifragilistic yo', { maxTokens: 5, overlapTokens: 0, countTokens: chars })).toEqual([
      'hi', 'supercalifragilistic', 'yo',
    ]);
  });

  it('always makes progress even when overlap could cover the whole chunk', () => {
    const counter = vi.fn(wc);
    const out = chunkByTokens('a b c d', { maxTokens: 2, overlapTokens: 1, countTokens: counter });
    expect(out).toEqual(['a b', 'b c', 'c d']);
    expect(chunkByTokens('   ', { maxTokens: 2, overlapTokens: 1, countTokens: wc })).toEqual([]);
  });

  it('rejects overlapTokens >= maxTokens', () => {
    expect(() => chunkByTokens('a', { maxTokens: 2, overlapTokens: 2, countTokens: wc })).toThrow(RangeError);
  });
});

describe('L3 · stable ids and offsets for citations', () => {
  const opts = { maxTokens: 3, overlapTokens: 0, countTokens: wc };

  it('offsets point back into the original text', () => {
    const text = '  The cat sat.\n\nThe dog ran far away.';
    const chunks = chunkDocument('doc1', text, opts);
    for (const c of chunks) expect(text.slice(c.start, c.end)).toBe(c.text);
    expect(chunks.map((c) => c.index)).toEqual([0, 1, 2]);
    expect(chunks[0]).toMatchObject({ docId: 'doc1', start: 2, tokenCount: 3 });
    expect(chunkSpans(text, opts)[0]).toEqual({ text: 'The cat sat.', start: 2, end: 14 });
  });

  it('ids are 16 hex chars and identical across runs', () => {
    const a = chunkDocument('doc1', 'one two three four', opts);
    const b = chunkDocument('doc1', 'one two three four', opts);
    expect(a[0]!.id).toMatch(/^[0-9a-f]{16}$/);
    expect(a.map((c) => c.id)).toEqual(b.map((c) => c.id));
    expect(a[0]!.id).toBe(chunkId('doc1', 'one two three', 0));
  });

  it('ids depend on the document and stay unique for repeated text', () => {
    const text = 'same same same same same same';
    const chunks = chunkDocument('doc1', text, opts);
    expect(chunks[0]!.text).toBe(chunks[1]!.text);
    expect(new Set(chunks.map((c) => c.id)).size).toBe(2);
    expect(chunkDocument('doc2', text, opts)[0]!.id).not.toBe(chunks[0]!.id);
  });

  it('appending text keeps the ids of earlier chunks', () => {
    const before = chunkDocument('d', 'a b c d e f', opts);
    const after = chunkDocument('d', 'a b c d e f g h i', opts);
    expect(after.slice(0, 2).map((c) => c.id)).toEqual(before.map((c) => c.id));
  });

  it('chunksForRange finds the chunks a cited span came from', () => {
    const text = 'a b c d e f g';
    const chunks = chunkDocument('d', text, opts); // [0,5) [6,11) [12,13)
    expect(chunksForRange(chunks, 0, 1)).toEqual([chunks[0]!.id]);
    expect(chunksForRange(chunks, 4, 7)).toEqual([chunks[0]!.id, chunks[1]!.id]);
    expect(chunksForRange(chunks, 5, 6)).toEqual([]); // the space between chunks
    expect(() => chunksForRange(chunks, 3, 1)).toThrow(RangeError);
  });
});
