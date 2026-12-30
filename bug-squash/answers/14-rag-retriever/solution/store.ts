import type { Chunk, Metadata, SearchHit, StoredChunk } from './types';
import { cosineSimilarity } from './vectors';

export function matchesFilter(metadata: Metadata, filter: Metadata): boolean {
  return Object.entries(filter).every(([key, value]) => metadata[key] === value);
}

function withoutVector({ vector: _vector, ...chunk }: StoredChunk): Chunk {
  return chunk;
}

/** Brute-force in-memory vector store. Fine for a few thousand chunks. */
export class VectorStore {
  private readonly chunks = new Map<string, StoredChunk>();

  /** Replaces every chunk of the document with the given ones. */
  upsertDocument(docId: string, chunks: StoredChunk[]): void {
    this.removeDocument(docId);
    for (const chunk of chunks) this.chunks.set(chunk.id, chunk);
  }

  removeDocument(docId: string): number {
    let removed = 0;
    for (const [id, chunk] of this.chunks) {
      if (chunk.docId === docId) {
        this.chunks.delete(id);
        removed++;
      }
    }
    return removed;
  }

  get size(): number {
    return this.chunks.size;
  }

  chunksOf(docId: string): Chunk[] {
    return [...this.chunks.values()]
      .filter((c) => c.docId === docId)
      .sort((a, b) => a.index - b.index)
      .map(withoutVector);
  }

  /** The k most similar chunks among those matching `filter`, best first. */
  search(query: number[], k: number, filter?: Metadata): SearchHit[] {
    const hits: SearchHit[] = [];
    for (const chunk of this.chunks.values()) {
      if (filter && !matchesFilter(chunk.metadata, filter)) continue;
      hits.push({ chunk: withoutVector(chunk), score: cosineSimilarity(query, chunk.vector) });
    }
    hits.sort((a, b) => b.score - a.score || (a.chunk.id < b.chunk.id ? -1 : 1));
    return hits.slice(0, k);
  }
}
