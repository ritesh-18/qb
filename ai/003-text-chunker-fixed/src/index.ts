// Write your solution here. Keep exported names and signatures.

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

// L1
export function chunkByChars(text: string, size: number, overlap: number): string[] {
  throw new Error('TODO');
}

// L2
export function chunkSpans(text: string, opts: TokenChunkOptions): Span[] {
  throw new Error('TODO');
}

export function chunkByTokens(text: string, opts: TokenChunkOptions): string[] {
  throw new Error('TODO');
}

// L3
export function chunkId(docId: string, text: string, occurrence: number): string {
  throw new Error('TODO');
}

export function chunkDocument(docId: string, text: string, opts: TokenChunkOptions): Chunk[] {
  throw new Error('TODO');
}

export function chunksForRange(chunks: Chunk[], start: number, end: number): string[] {
  throw new Error('TODO');
}
