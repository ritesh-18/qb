import { describe, it, expect } from 'vitest';
import { chunkText, chunkDocument, Retriever, VectorStore, matchesFilter, dot, norm } from '../src/index';
import { handbook, embedder, unevenLatency } from './fixtures';

describe('chunking', () => {
  it('splits text into overlapping windows', () => {
    const pieces = chunkText('abcdefghij', { size: 4, overlap: 1 });
    expect(pieces.map((p) => p.text)).toEqual(['abcd', 'defg', 'ghij']);
    expect(pieces[1]).toMatchObject({ start: 3, end: 7 });
  });

  it('a short text is one chunk', () => {
    expect(chunkText('hi', { size: 10, overlap: 2 })).toEqual([{ text: 'hi', start: 0, end: 2 }]);
  });

  it('rejects an overlap as large as the chunk', () => {
    expect(() => chunkText('abc', { size: 4, overlap: 4 })).toThrow(RangeError);
  });

  it('covers the whole document, including the last sentence', () => {
    const doc = handbook()[0]!;
    const chunks = chunkDocument(doc, { size: 120, overlap: 20 });
    expect(chunks.at(-1)!.end).toBe(doc.text.length);
    expect(chunks.at(-1)!.text.endsWith('the next year.')).toBe(true);
  });

  it('chunk ids and metadata come from the document', () => {
    const chunks = chunkDocument(handbook().find((d) => d.id === 'laptop')!, { size: 100, overlap: 10 });
    expect(chunks[0]).toMatchObject({ id: 'laptop#0', docId: 'laptop', index: 0, metadata: { dept: 'it', year: 2025 } });
  });
});

describe('vectors and filters', () => {
  it('dot and norm', () => {
    expect(dot([1, 2, 3], [4, 5, 6])).toBe(32);
    expect(norm([3, 4])).toBe(5);
    expect(() => dot([1], [1, 2])).toThrow(RangeError);
  });

  it('metadata filters need every key to match', () => {
    expect(matchesFilter({ dept: 'hr', year: 2026 }, { dept: 'hr' })).toBe(true);
    expect(matchesFilter({ dept: 'hr', year: 2026 }, { dept: 'hr', year: 2025 })).toBe(false);
  });
});

describe('retrieval', () => {
  async function indexed(concurrency = 1) {
    const r = new Retriever(embedder(), { size: 160, overlap: 30 }, concurrency);
    await r.index(handbook());
    return r;
  }

  it('returns at most k hits', async () => {
    const r = await indexed();
    const hits = await r.retrieve('leave policy', { k: 2 });
    expect(hits.length).toBe(2);
  });

  it('the best match comes first', async () => {
    const r = await indexed();
    const hits = await r.retrieve('report a stolen laptop to IT', { k: 3 });
    expect(hits[0]!.chunk.docId).toBe('laptop');
    const scores = hits.map((h) => h.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });

  it('a short, focused passage beats a long one that only shares common words', async () => {
    const r = await indexed();
    const [top] = await r.retrieve('is the lunch in the canteen free', { k: 1 });
    expect(top!.chunk.docId).toBe('canteen');
  });

  it('scores are cosine similarities between 0 and 1', async () => {
    const r = await indexed();
    const hits = await r.retrieve('casual leaves sick leaves', { k: 4 });
    for (const h of hits) {
      expect(h.score).toBeGreaterThan(0);
      expect(h.score).toBeLessThanOrEqual(1);
    }
  });

  it('indexing with parallel embedding requests gives the same answers', async () => {
    const r = new Retriever(unevenLatency(embedder()), { size: 160, overlap: 30 }, 4);
    await r.index(handbook());
    const [top] = await r.retrieve('doctor certificate for sick leave', { k: 1 });
    expect(top!.chunk.text).toContain('doctor certificate');
  });

  it('formats hits as a cited context block', () => {
    const store = new VectorStore();
    expect(store.size).toBe(0);
    const r = new Retriever(embedder());
    const text = r.buildContext([
      { chunk: { id: 'leave#0', docId: 'leave', index: 0, text: ' 12 casual leaves ', start: 0, end: 18, metadata: {} }, score: 0.9 },
    ]);
    expect(text).toBe('[leave#0] 12 casual leaves');
  });
});
