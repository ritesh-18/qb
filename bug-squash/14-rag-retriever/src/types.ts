export type Metadata = Record<string, string | number | boolean>;

export interface SourceDocument {
  id: string;
  text: string;
  metadata?: Metadata;
}

export interface Chunk {
  /** `${docId}#${index}` */
  id: string;
  docId: string;
  index: number;
  text: string;
  /** Character offsets into the source text. `end` is exclusive. */
  start: number;
  end: number;
  metadata: Metadata;
}

export interface StoredChunk extends Chunk {
  vector: number[];
}

export interface Embedder {
  readonly dimensions: number;
  embed(text: string): Promise<number[]>;
}

export interface SearchHit {
  chunk: Chunk;
  /** Cosine similarity, -1 to 1. Higher is more similar. */
  score: number;
}

export interface ChunkOptions {
  /** Characters per chunk. */
  size: number;
  /** Characters shared between neighbouring chunks. Must be less than size. */
  overlap: number;
}

export interface RetrieveOptions {
  /** How many hits to return. Default 4. */
  k?: number;
  /** Only chunks whose metadata has all of these key/value pairs. */
  filter?: Metadata;
  /** Drop hits with a score at or below this. Default 0. */
  minScore?: number;
}
