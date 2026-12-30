// Write your solution here. Keep exported names and signatures.
// Tip: `import { createHash } from 'node:crypto';` gives you sha256.

export type SourceDoc = { id: string; text: string };
export type Embedder = { model: string; embed(texts: string[]): Promise<number[][]> };
export type StoredChunk = { id: string; docId: string; text: string; hash: string; vector: number[]; model: string };
export type Diff = { added: string[]; changed: string[]; deleted: string[]; unchanged: string[] };
export type SyncReport = Diff & { embeddedChunks: number; reusedChunks: number; deletedChunks: number };
export type MigrationStatus = { from: string; to: string; migrated: number; total: number };
export type IngestorOptions = { embedder: Embedder; chunkSize?: number; maxBatch?: number };

// L1
export function sha256(text: string): string {
  throw new Error('TODO');
}

export function chunkText(text: string, size: number): string[] {
  throw new Error('TODO');
}

export class Ingestor {
  constructor(opts: IngestorOptions) {
    throw new Error('TODO: implement Ingestor');
  }

  get activeModel(): string {
    throw new Error('TODO');
  }

  // L1
  diff(docs: SourceDoc[]): Diff {
    throw new Error('TODO');
  }

  chunks(): StoredChunk[] {
    throw new Error('TODO');
  }

  // L1, made incremental in L2, dual-writing in L3
  async sync(docs: SourceDoc[]): Promise<SyncReport> {
    throw new Error('TODO');
  }

  // L3
  startMigration(embedder: Embedder): void {
    throw new Error('TODO');
  }

  migrationStatus(): MigrationStatus | null {
    throw new Error('TODO');
  }

  async migrateStep(maxChunks: number): Promise<{ migrated: number; remaining: number }> {
    throw new Error('TODO');
  }

  cutover(): void {
    throw new Error('TODO');
  }
}
