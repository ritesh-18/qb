// Write your solution here. Keep exported names and signatures.

export const DEFAULT_SEPARATORS = ['\n\n', '\n', ' ', ''];

export type SplitterOptions = { chunkSize: number; chunkOverlap?: number; separators?: string[] };

export type ChunkKind = 'text' | 'code' | 'table';
export type DocChunk = {
  text: string;
  metadata: Record<string, unknown> & { index: number; kind: ChunkKind; oversized: boolean };
};

// L1
export function splitRecursive(text: string, maxSize: number, separators: string[] = DEFAULT_SEPARATORS): string[] {
  throw new Error('TODO');
}

// L2
export function mergeSplits(splits: string[], separator: string, chunkSize: number, chunkOverlap: number): string[] {
  throw new Error('TODO');
}

export class RecursiveSplitter {
  readonly chunkSize: number;
  readonly chunkOverlap: number;
  readonly separators: string[];

  constructor(opts: SplitterOptions) {
    throw new Error('TODO');
  }

  splitText(text: string): string[] {
    throw new Error('TODO');
  }
}

// L3
export function segmentBlocks(text: string): Array<{ kind: ChunkKind; text: string }> {
  throw new Error('TODO');
}

export function splitDocument(
  text: string,
  opts: SplitterOptions & { metadata?: Record<string, unknown> },
): DocChunk[] {
  throw new Error('TODO');
}
