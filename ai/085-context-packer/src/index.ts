// Write your solution here. Keep exported names and signatures.

/** A retrieved chunk. `start`/`end` are character offsets in the source document (end exclusive). */
export type Chunk = { id: string; source: string; text: string; score: number; start: number; end: number };

export type PackOptions = {
  countTokens: (text: string) => number;
  dedupe?: boolean; // L2
  order?: 'score' | 'source' | 'edges'; // 'source' is L2, 'edges' is L3
  overheadPerChunk?: number; // L3
};

export type Packed = { chunks: Chunk[]; usedTokens: number; dropped: string[] };

export type Citation = { id: string; source: string; start: number; end: number };

// L1 (L2 and L3 add options)
export function pack(chunks: Chunk[], budget: number, opts: PackOptions): Packed {
  throw new Error('TODO');
}

// L3
export function buildContext(
  chunks: Chunk[],
  budget: number,
  opts: PackOptions,
): { text: string; citations: Record<number, Citation>; usedTokens: number } {
  throw new Error('TODO');
}

export function resolveCitations(
  answer: string,
  citations: Record<number, Citation>,
): { cited: Citation[]; sources: string[]; unknown: number[] } {
  throw new Error('TODO');
}
