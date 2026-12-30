import { createHash } from 'node:crypto';

export type TokenChunkOptions = {
  maxTokens: number;
  overlapTokens: number;
  countTokens: (text: string) => number;
};

export type Span = { text: string; start: number; end: number };

export type Chunk = {
  id: string;
  docId: string;
  index: number;
  text: string;
  start: number; // UTF-16 offset into the original text, inclusive
  end: number; // exclusive: original.slice(start, end) === text
  tokenCount: number;
};

// ---------- L1 ----------

export function chunkByChars(text: string, size: number, overlap: number): string[] {
  if (!Number.isInteger(size) || size < 1) throw new RangeError('size must be a positive integer');
  if (!Number.isInteger(overlap) || overlap < 0 || overlap >= size) {
    throw new RangeError('overlap must be an integer in [0, size)');
  }
  const cps = Array.from(text); // code points, so emoji are never cut in half
  const step = size - overlap;
  const out: string[] = [];
  for (let start = 0; start < cps.length; start += step) {
    out.push(cps.slice(start, start + size).join(''));
    if (start + size >= cps.length) break; // this chunk reached the end; another would be pure overlap
  }
  return out;
}

// ---------- L2 ----------

type Word = { start: number; end: number };

function words(text: string): Word[] {
  return Array.from(text.matchAll(/\S+/g), (m) => ({ start: m.index, end: m.index + m[0].length }));
}

export function chunkSpans(text: string, opts: TokenChunkOptions): Span[] {
  const { maxTokens, overlapTokens, countTokens } = opts;
  if (!Number.isInteger(maxTokens) || maxTokens < 1) throw new RangeError('maxTokens must be a positive integer');
  if (!Number.isInteger(overlapTokens) || overlapTokens < 0 || overlapTokens >= maxTokens) {
    throw new RangeError('overlapTokens must be an integer in [0, maxTokens)');
  }
  const ws = words(text);
  const slice = (i: number, j: number) => text.slice(ws[i]!.start, ws[j]!.end); // words i..j inclusive
  const out: Span[] = [];
  let i = 0;
  while (i < ws.length) {
    // Grow the chunk word by word while it still fits. A single oversized word stands alone.
    let j = i;
    while (j + 1 < ws.length && countTokens(slice(i, j + 1)) <= maxTokens) j++;
    out.push({ text: slice(i, j), start: ws[i]!.start, end: ws[j]!.end });
    if (j === ws.length - 1) break;
    // Next chunk starts at the earliest word k > i whose tail (k..j) fits in the overlap.
    let k = j + 1;
    while (k - 1 > i && countTokens(slice(k - 1, j)) <= overlapTokens) k--;
    i = k;
  }
  return out;
}

export function chunkByTokens(text: string, opts: TokenChunkOptions): string[] {
  return chunkSpans(text, opts).map((s) => s.text);
}

// ---------- L3 ----------

export function chunkId(docId: string, text: string, occurrence: number): string {
  return createHash('sha256').update(`${docId}\u0000${occurrence}\u0000${text}`).digest('hex').slice(0, 16);
}

export function chunkDocument(docId: string, text: string, opts: TokenChunkOptions): Chunk[] {
  const seen = new Map<string, number>();
  return chunkSpans(text, opts).map((s, index) => {
    // Content-based id; the occurrence number separates chunks with identical text.
    const occurrence = seen.get(s.text) ?? 0;
    seen.set(s.text, occurrence + 1);
    return {
      id: chunkId(docId, s.text, occurrence),
      docId,
      index,
      text: s.text,
      start: s.start,
      end: s.end,
      tokenCount: opts.countTokens(s.text),
    };
  });
}

/** Ids of chunks that overlap the half-open range [start, end), in document order. */
export function chunksForRange(chunks: Chunk[], start: number, end: number): string[] {
  if (end < start) throw new RangeError('end must be >= start');
  return chunks.filter((c) => c.start < end && start < c.end).map((c) => c.id);
}
