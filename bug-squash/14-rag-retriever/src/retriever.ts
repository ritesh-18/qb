import type { ChunkOptions, Embedder, RetrieveOptions, SearchHit, SourceDocument } from './types';
import { chunkDocument } from './chunker';
import { embedAll } from './embedding';
import { VectorStore, matchesFilter } from './store';

export const DEFAULT_CHUNKING: ChunkOptions = { size: 400, overlap: 50 };

export class Retriever {
  readonly store = new VectorStore();

  constructor(
    private readonly embedder: Embedder,
    private readonly chunking: ChunkOptions = DEFAULT_CHUNKING,
    /** Embedding requests in flight while indexing. The free API tier allows 1. */
    private readonly concurrency = 1,
  ) {}

  /** Chunks, embeds and stores each document. Re-indexing a document replaces it. */
  async index(docs: SourceDocument[]): Promise<number> {
    let total = 0;
    for (const doc of docs) {
      const chunks = chunkDocument(doc, this.chunking);
      const vectors = await embedAll(this.embedder, chunks.map((c) => c.text), this.concurrency);
      this.store.upsertDocument(
        doc.id,
        chunks.map((chunk, i) => ({ ...chunk, vector: vectors[i]! })),
      );
      total += chunks.length;
    }
    return total;
  }

  async retrieve(query: string, options: RetrieveOptions = {}): Promise<SearchHit[]> {
    const { k = 4, filter, minScore = 0 } = options;
    if (k <= 0) return [];
    const queryVector = await this.embedder.embed(query);
    const hits = this.store.search(queryVector, k);
    return hits.filter((hit) => hit.score > minScore && (!filter || matchesFilter(hit.chunk.metadata, filter)));
  }

  /** Formats hits as a context block for the LLM prompt, with citations. */
  buildContext(hits: SearchHit[]): string {
    return hits.map((h) => `[${h.chunk.id}] ${h.chunk.text.trim()}`).join('\n\n');
  }
}
