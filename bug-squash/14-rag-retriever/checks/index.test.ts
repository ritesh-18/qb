import { describe, it, expect } from 'vitest';
import { Retriever, embedAll, cosineSimilarity, chunkText, type SourceDocument } from '../src/index';
import { handbook, embedder, unevenLatency } from '../tests/fixtures';

const CHUNKING = { size: 160, overlap: 30 };

describe('checks: metadata filter', () => {
  it('a filtered query still returns k hits when enough matching chunks exist', async () => {
    const r = new Retriever(embedder(), CHUNKING);
    await r.index(handbook());
    const hits = await r.retrieve('rupees reimbursed per day for travel, home and leave', { k: 3, filter: { dept: 'hr' } });
    expect(hits.length).toBe(3);
    expect(hits.every((h) => h.chunk.metadata.dept === 'hr')).toBe(true);
  });

  it('a filter on a small department still finds its documents', async () => {
    const r = new Retriever(embedder(), CHUNKING);
    await r.index(handbook());
    const hits = await r.retrieve('reimbursed rupees bills', { k: 2, filter: { dept: 'it' } });
    expect(hits.map((h) => h.chunk.docId)).toContain('laptop');
  });
});

describe('checks: re-indexing a document', () => {
  it('a shorter new version leaves no chunks from the old version', async () => {
    const r = new Retriever(embedder(), CHUNKING);
    await r.index(handbook());
    const before = r.store.chunksOf('reimbursement').length;
    expect(before).toBeGreaterThan(2);

    const updated: SourceDocument = {
      id: 'reimbursement',
      metadata: { dept: 'finance', year: 2027 },
      text: 'Travel and expense reimbursement. All claims now go through the new Zoho expense app.',
    };
    await r.index([updated]);
    const chunks = r.store.chunksOf('reimbursement');
    expect(chunks.length).toBe(1);
    expect(chunks.every((c) => c.metadata.year === 2027)).toBe(true);
  });

  it('deleted text can no longer be retrieved', async () => {
    const r = new Retriever(embedder(), CHUNKING);
    await r.index(handbook());
    await r.index([{ id: 'reimbursement', metadata: { dept: 'finance', year: 2027 }, text: 'Use the Zoho expense app.' }]);
    const hits = await r.retrieve('claims older than 90 days are rejected', { k: 5 });
    expect(hits.some((h) => h.chunk.text.includes('90 days'))).toBe(false);
  });
});

describe('checks: earlier fixes hold up', () => {
  it('embedAll keeps results in input order with uneven latency', async () => {
    const plain = embedder();
    const texts = ['casual leave', 'sick leave certificate', 'laptop stolen', 'hotel cap', 'cab after 9 pm', 'wfh'];
    const parallel = await embedAll(unevenLatency(plain), texts, 3);
    const sequential = await Promise.all(texts.map((t) => plain.embed(t)));
    expect(parallel).toEqual(sequential);
  });

  it('cosine similarity ignores vector length', () => {
    expect(cosineSimilarity([1, 2, 0], [2, 4, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 3])).toBe(0);
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
  });

  it('chunks cover every character for many text lengths', () => {
    for (let len = 1; len <= 60; len++) {
      const text = 'x'.repeat(len - 1) + 'Z';
      const pieces = chunkText(text, { size: 10, overlap: 3 });
      expect(pieces.at(-1)!.end).toBe(len);
    }
  });
});
