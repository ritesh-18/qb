import { createHash } from 'node:crypto';

export type SourceDoc = { id: string; text: string };
export type Embedder = { model: string; embed(texts: string[]): Promise<number[][]> };
export type StoredChunk = { id: string; docId: string; text: string; hash: string; vector: number[]; model: string };
export type Diff = { added: string[]; changed: string[]; deleted: string[]; unchanged: string[] };
export type SyncReport = Diff & { embeddedChunks: number; reusedChunks: number; deletedChunks: number };
export type MigrationStatus = { from: string; to: string; migrated: number; total: number };
export type IngestorOptions = { embedder: Embedder; chunkSize?: number; maxBatch?: number };

export function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function chunkText(text: string, size: number): string[] {
  if (!Number.isInteger(size) || size < 1) throw new RangeError('chunk size must be a positive integer');
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out;
}

type PlannedChunk = { id: string; docId: string; text: string; hash: string };
type ShadowEntry = { hash: string; vector: number[] };
type Migration = { embedder: Embedder; shadow: Map<string, ShadowEntry> };

const sorted = (xs: Iterable<string>) => [...xs].sort();

export class Ingestor {
  private embedder: Embedder;
  private readonly chunkSize: number;
  private readonly maxBatch: number;
  private readonly docs = new Map<string, { hash: string; chunkIds: string[] }>();
  private readonly store = new Map<string, StoredChunk>();
  private migration: Migration | null = null;

  constructor(opts: IngestorOptions) {
    this.embedder = opts.embedder;
    this.chunkSize = opts.chunkSize ?? 200;
    this.maxBatch = opts.maxBatch ?? 64;
    if (!Number.isInteger(this.chunkSize) || this.chunkSize < 1) throw new RangeError('chunkSize must be a positive integer');
    if (!Number.isInteger(this.maxBatch) || this.maxBatch < 1) throw new RangeError('maxBatch must be a positive integer');
  }

  get activeModel(): string {
    return this.embedder.model;
  }

  // ---------- L1 ----------

  diff(docs: SourceDoc[]): Diff {
    const seen = new Set<string>();
    const added: string[] = [], changed: string[] = [], unchanged: string[] = [];
    for (const d of docs) {
      if (seen.has(d.id)) throw new Error(`duplicate document id: ${d.id}`);
      seen.add(d.id);
      const old = this.docs.get(d.id);
      if (!old) added.push(d.id);
      else if (old.hash !== sha256(d.text)) changed.push(d.id);
      else unchanged.push(d.id);
    }
    const deleted = [...this.docs.keys()].filter((id) => !seen.has(id));
    return { added: sorted(added), changed: sorted(changed), deleted: sorted(deleted), unchanged: sorted(unchanged) };
  }

  chunks(): StoredChunk[] {
    return sorted(this.store.keys()).map((id) => ({ ...this.store.get(id)! }));
  }

  // ---------- L1 + L2 (+ dual writes in L3) ----------

  async sync(docs: SourceDoc[]): Promise<SyncReport> {
    const d = this.diff(docs);
    const byId = new Map(docs.map((doc) => [doc.id, doc]));

    // 1. Plan the chunks of every new or changed document.
    const planned: PlannedChunk[] = [];
    for (const docId of [...d.added, ...d.changed]) {
      chunkText(byId.get(docId)!.text, this.chunkSize).forEach((text, i) =>
        planned.push({ id: `${docId}#${i}`, docId, text, hash: sha256(text) }),
      );
    }

    // 2. Reuse vectors for content we already embedded (any document); embed the rest once per unique text.
    const known = new Map<string, number[]>();
    for (const c of this.store.values()) known.set(c.hash, c.vector);
    const reusedChunks = planned.filter((p) => known.has(p.hash)).length;
    const fresh = await this.embedMissing(this.embedder, planned, known);

    let shadowFresh = new Map<string, number[]>();
    let shadowKnown = new Map<string, number[]>();
    if (this.migration) {
      // Dual write: new content goes into the shadow index too, so the migration never falls behind.
      for (const e of this.migration.shadow.values()) shadowKnown.set(e.hash, e.vector);
      shadowFresh = await this.embedMissing(this.migration.embedder, planned, shadowKnown);
    }

    // 3. Commit. Nothing above changed state, so a failed embed call leaves the index as it was.
    const removed: string[] = [];
    for (const docId of [...d.deleted, ...d.changed]) {
      for (const cid of this.docs.get(docId)!.chunkIds) removed.push(cid);
      this.docs.delete(docId);
    }
    const plannedIds = new Set(planned.map((p) => p.id));
    const stale = removed.filter((cid) => !plannedIds.has(cid));
    for (const cid of removed) {
      this.store.delete(cid);
      this.migration?.shadow.delete(cid);
    }
    for (const p of planned) {
      const vector = known.get(p.hash) ?? fresh.get(p.hash)!;
      this.store.set(p.id, { ...p, vector, model: this.embedder.model });
      if (this.migration) {
        this.migration.shadow.set(p.id, { hash: p.hash, vector: shadowKnown.get(p.hash) ?? shadowFresh.get(p.hash)! });
      }
    }
    for (const docId of [...d.added, ...d.changed]) {
      this.docs.set(docId, {
        hash: sha256(byId.get(docId)!.text),
        chunkIds: planned.filter((p) => p.docId === docId).map((p) => p.id),
      });
    }

    return { ...d, embeddedChunks: fresh.size, reusedChunks, deletedChunks: stale.length };
  }

  // ---------- L3 ----------

  startMigration(embedder: Embedder): void {
    if (this.migration) throw new Error('a migration is already running');
    if (embedder.model === this.embedder.model) throw new Error('cannot migrate to the same model');
    this.migration = { embedder, shadow: new Map() };
  }

  migrationStatus(): MigrationStatus | null {
    if (!this.migration) return null;
    const total = this.store.size;
    return { from: this.embedder.model, to: this.migration.embedder.model, migrated: total - this.pending().length, total };
  }

  async migrateStep(maxChunks: number): Promise<{ migrated: number; remaining: number }> {
    const m = this.migration;
    if (!m) throw new Error('no migration is running');
    if (!Number.isInteger(maxChunks) || maxChunks < 1) throw new RangeError('maxChunks must be a positive integer');
    const batch = this.pending().slice(0, maxChunks).map((id) => this.store.get(id)!);
    const vectors = await this.embedMissing(m.embedder, batch, new Map());
    for (const c of batch) m.shadow.set(c.id, { hash: c.hash, vector: vectors.get(c.hash)! });
    return { migrated: batch.length, remaining: this.pending().length };
  }

  cutover(): void {
    const m = this.migration;
    if (!m) throw new Error('no migration is running');
    const left = this.pending().length;
    if (left > 0) throw new Error(`migration incomplete: ${left} chunks remaining`);
    for (const [id, c] of this.store) {
      this.store.set(id, { ...c, vector: m.shadow.get(id)!.vector, model: m.embedder.model });
    }
    this.embedder = m.embedder;
    this.migration = null;
  }

  /** Active chunk ids (sorted) whose shadow vector is missing or out of date. */
  private pending(): string[] {
    const shadow = this.migration?.shadow;
    if (!shadow) return [];
    return sorted(this.store.keys()).filter((id) => shadow.get(id)?.hash !== this.store.get(id)!.hash);
  }

  /** Embeds every unique text whose hash isn't in `known`, in batches. Returns hash → vector. */
  private async embedMissing(
    embedder: Embedder,
    items: { text: string; hash: string }[],
    known: Map<string, number[]>,
  ): Promise<Map<string, number[]>> {
    const todo = new Map<string, string>(); // hash -> text
    for (const it of items) if (!known.has(it.hash) && !todo.has(it.hash)) todo.set(it.hash, it.text);
    const entries = [...todo];
    const out = new Map<string, number[]>();
    for (let i = 0; i < entries.length; i += this.maxBatch) {
      const batch = entries.slice(i, i + this.maxBatch);
      const vectors = await embedder.embed(batch.map(([, text]) => text));
      if (vectors.length !== batch.length) throw new Error(`embedder returned ${vectors.length} vectors for ${batch.length} texts (length mismatch)`);
      batch.forEach(([hash], j) => out.set(hash, vectors[j]!));
    }
    return out;
  }
}
