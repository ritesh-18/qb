import { describe, it, expect } from 'vitest';
import { splitRecursive, mergeSplits, RecursiveSplitter, segmentBlocks, splitDocument } from '../src/index';

describe('L1 · recursive split down to max size', () => {
  it('returns the text unchanged when it already fits', () => {
    expect(splitRecursive('short text', 50)).toEqual(['short text']);
    expect(splitRecursive('', 5)).toEqual([]);
  });

  it('tries paragraph, then line, then word separators, only where needed', () => {
    const text = 'Hello world.\n\nThis is a test\nof splitting';
    expect(splitRecursive(text, 12)).toEqual(['Hello world.', 'This', 'is', 'a', 'test', 'of splitting']);
  });

  it('falls back to single characters with the empty separator', () => {
    expect(splitRecursive('abcdef', 2)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('every piece is within maxSize, and custom separators are respected', () => {
    const text = 'a;b;cccccc;dd';
    const parts = splitRecursive(text, 3, [';']);
    expect(parts).toEqual(['a', 'b', 'ccc', 'ccc', 'dd']); // hard cut when no separator is left
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(3);
  });

  it('rejects a non-positive maxSize', () => {
    expect(() => splitRecursive('abc', 0)).toThrow(RangeError);
  });
});

describe('L2 · merge small pieces back up with overlap', () => {
  it('mergeSplits packs pieces with the separator up to chunkSize', () => {
    expect(mergeSplits(['aaa', 'bbb', 'ccc', 'ddd'], ' ', 7, 0)).toEqual(['aaa bbb', 'ccc ddd']);
  });

  it('mergeSplits carries pieces forward as overlap', () => {
    expect(mergeSplits(['aaa', 'bbb', 'ccc', 'ddd'], ' ', 7, 3)).toEqual(['aaa bbb', 'bbb ccc', 'ccc ddd']);
  });

  it('overlap only keeps pieces that fit in chunkOverlap', () => {
    const s = new RecursiveSplitter({ chunkSize: 10, chunkOverlap: 4 });
    // 'three' (5 chars) is too big to be overlap, so 'four five' starts fresh.
    expect(s.splitText('one two three four five six')).toEqual(['one two', 'two three', 'four five', 'five six']);
  });

  it('keeps paragraphs whole when they fit and splits only the big one', () => {
    const s = new RecursiveSplitter({ chunkSize: 20 });
    expect(s.splitText('Para one is here.\n\nPara two is longer than twenty chars.\n\nThree')).toEqual([
      'Para one is here.',
      'Para two is longer',
      'than twenty chars.',
      'Three',
    ]);
  });

  it('trims chunks and drops empty ones', () => {
    const s = new RecursiveSplitter({ chunkSize: 30 });
    expect(s.splitText('\n\n  hello  \n\n\n\n')).toEqual(['hello']);
  });

  it('never produces a chunk longer than chunkSize for normal text', () => {
    const s = new RecursiveSplitter({ chunkSize: 25, chunkOverlap: 5 });
    const text = 'The quick brown fox jumps over the lazy dog. '.repeat(10);
    for (const c of s.splitText(text)) expect(c.length).toBeLessThanOrEqual(25);
  });

  it('validates options', () => {
    expect(() => new RecursiveSplitter({ chunkSize: 10, chunkOverlap: 10 })).toThrow(RangeError);
    expect(() => new RecursiveSplitter({ chunkSize: 0 })).toThrow(RangeError);
  });
});

describe('L3 · code blocks and tables stay whole', () => {
  const doc = 'Intro text here.\n\n```ts\nconst a = 1;\nconst b = 2;\n```\nAfter code.\n| a | b |\n| - | - |\n| 1 | 2 |\nEnd.';

  it('segmentBlocks finds prose, code and table blocks in order', () => {
    expect(segmentBlocks(doc).map((b) => b.kind)).toEqual(['text', 'code', 'text', 'table', 'text']);
    expect(segmentBlocks(doc)[1]!.text).toBe('```ts\nconst a = 1;\nconst b = 2;\n```');
  });

  it('never splits a code block or table, and flags oversized ones', () => {
    const chunks = splitDocument(doc, { chunkSize: 20 });
    expect(chunks.map((c) => c.text)).toEqual([
      'Intro text here.',
      '```ts\nconst a = 1;\nconst b = 2;\n```',
      'After code.',
      '| a | b |\n| - | - |\n| 1 | 2 |',
      'End.',
    ]);
    expect(chunks[1]!.metadata).toMatchObject({ kind: 'code', oversized: true });
    expect(chunks[0]!.metadata).toMatchObject({ kind: 'text', oversized: false });
  });

  it('adds index and copies caller metadata to every chunk', () => {
    const chunks = splitDocument(doc, { chunkSize: 200, metadata: { source: 'x.md' } });
    expect(chunks.map((c) => c.metadata.index)).toEqual([0, 1, 2, 3, 4]);
    for (const c of chunks) expect(c.metadata.source).toBe('x.md');
  });

  it('an unclosed fence runs to the end of the document', () => {
    const chunks = splitDocument('Text.\n```\ncode line one\ncode line two', { chunkSize: 10 });
    expect(chunks.map((c) => c.metadata.kind)).toEqual(['text', 'code']);
    expect(chunks[1]!.text).toBe('```\ncode line one\ncode line two');
  });

  it('prose around blocks is still split recursively', () => {
    const chunks = splitDocument('alpha beta gamma delta\n```\nx\n```', { chunkSize: 11 });
    expect(chunks.map((c) => c.text)).toEqual(['alpha beta', 'gamma delta', '```\nx\n```']);
  });
});
