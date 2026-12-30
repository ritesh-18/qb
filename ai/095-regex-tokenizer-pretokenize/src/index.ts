// Write your solution here. Keep exported names and signatures.

export type ChunkKind = 'word' | 'number' | 'punct' | 'space';

// L1
export function splitBasic(text: string): string[] {
  throw new Error('TODO');
}

export function classify(chunk: string): ChunkKind {
  throw new Error('TODO');
}

// L2
export function splitGPT(text: string): string[] {
  throw new Error('TODO');
}

// L3
export class ChunkEncoder {
  constructor(vocab: string[], opts: { cacheSize?: number } = {}) {
    throw new Error('TODO: implement ChunkEncoder');
  }

  encodeChunk(chunk: string): number[] {
    throw new Error('TODO');
  }

  encode(text: string): number[] {
    throw new Error('TODO');
  }

  count(text: string): number {
    throw new Error('TODO');
  }

  decode(ids: number[]): string {
    throw new Error('TODO');
  }

  cacheStats(): { hits: number; misses: number; size: number } {
    throw new Error('TODO');
  }
}
