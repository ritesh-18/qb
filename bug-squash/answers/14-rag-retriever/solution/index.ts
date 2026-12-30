export type {
  Metadata,
  SourceDocument,
  Chunk,
  StoredChunk,
  Embedder,
  SearchHit,
  ChunkOptions,
  RetrieveOptions,
} from './types';
export { chunkText, chunkDocument, type TextPiece } from './chunker';
export { dot, norm, cosineSimilarity } from './vectors';
export { HashEmbedder, embedAll } from './embedding';
export { VectorStore, matchesFilter } from './store';
export { Retriever, DEFAULT_CHUNKING } from './retriever';
