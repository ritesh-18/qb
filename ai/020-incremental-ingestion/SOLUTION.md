# 020 · Incremental Ingestion and Re-indexing: Solution and analysis

## Why interviewers ask this

- **The ingestion pipeline is where most RAG time and money go.** Retrieval quality depends on the index being fresh, and embedding costs grow with every re-embed. Teams that start with "re-embed everything nightly" hit cost limits, rate limits and stale data. LlamaIndex's ingestion pipeline (with a document store that tracks hashes) and LangChain's indexing API (with a record manager) both exist to solve exactly this.
- **It tests data engineering basics:** content hashing, change detection, idempotent syncs, atomic commits, and safe deletes. These matter more in production than the choice of vector database.
- **Model migration is a real, recurring event.** Embedding providers release new models and retire old ones. Vectors from different models are **not comparable**, so a migration is a full re-index that must happen without downtime. Interviewers like this because it separates people who have run a RAG system from people who have only built a demo.

**What they expect from a 2-year AI engineer:** hash-based change detection (L1), chunk-level reuse with a clean, atomic commit (L2), and a zero-downtime migration plan with a shadow index, backfill and cutover (L3).

## The key idea

Two levels of hashing:

```
document hash  → did anything change?            (skip unchanged docs entirely)
chunk hash     → which pieces actually changed?   (reuse vectors for the rest)

"aaaabbbbcccc" → [aaaa][bbbb][cccc]
"aaaaBBBBcccc" → [aaaa][BBBB][cccc]      doc hash differs → doc is "changed"
                   ✓     ✗     ✓         chunk hashes: only BBBB is embedded
```

Plan first, then commit:

```
diff → plan chunks → look up known vectors by hash → embed the rest (may fail!)
                                                            │
                                      success ─────────────►│ commit: delete stale, write new
                                      failure ──► reject, state untouched
```

Migration with a shadow index:

```
         reads ──► ACTIVE (v1)                     SHADOW (v2)
                     ▲   ▲                           ▲   ▲
     sync (dual write)┘   └──────── same content ─────┘   │
                                    migrateStep(N) ───────┘  backfill old chunks in batches
     cutover(): only when nothing is pending → swap all vectors at once
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Change detection | Hash the whole document. `diff` is pure; `sync` applies it. |
| L2 | Chunk reuse + stale deletes | Reuse by **content hash**, embed unique texts once, batch calls, commit only after all embeds succeed. |
| L3 | Model migration | Shadow index keyed by chunk id with the hash it was built from. Dual writes during sync. Batched backfill. Cutover guarded by "nothing pending". |

**Why reuse by content hash, not by chunk id?** Ids depend on position. Insert one paragraph at the top of a document and every later chunk shifts, so id-based reuse re-embeds everything. Content-hash reuse also catches the same boilerplate (footers, disclaimers) across many documents. Note that our fixed-size chunker shifts chunk boundaries on insertions too, which is why real pipelines prefer splitting on paragraphs or headings: boundaries stay stable when text is added elsewhere.

**Why plan, then commit?** The embedding call is the step most likely to fail (rate limits, timeouts). If you delete old chunks first and then the embed fails, the index has holes and search silently gets worse. Doing all the network work first and committing at the end makes `sync` safe to retry.

**Why store the hash with each shadow vector?** A chunk can change after it was migrated. Comparing the shadow entry's hash with the active chunk's hash is a simple, always-correct definition of "pending", whatever order syncs and migration steps happen in.

**Why not mix models during the migration?** A query embedded with v2 compared against v1 document vectors gives meaningless similarities. So reads stay fully on v1 until **every** chunk has a v2 vector, then switch at once.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts).

Planning and reuse in `sync`:

```ts
const known = new Map<string, number[]>();
for (const c of this.store.values()) known.set(c.hash, c.vector);
const reusedChunks = planned.filter((p) => known.has(p.hash)).length;
const fresh = await this.embedMissing(this.embedder, planned, known);   // may throw: nothing changed yet
// ...dual-write embeds for the shadow index here, also before committing
// commit: delete old chunk ids, write planned chunks, update doc hashes
```

Pending chunks and cutover:

```ts
private pending(): string[] {
  const shadow = this.migration?.shadow;
  if (!shadow) return [];
  return sorted(this.store.keys()).filter((id) => shadow.get(id)?.hash !== this.store.get(id)!.hash);
}

cutover(): void {
  if (this.pending().length > 0) throw new Error('migration incomplete: ...');
  for (const [id, c] of this.store) this.store.set(id, { ...c, vector: m.shadow.get(id)!.vector, model: m.embedder.model });
  this.embedder = m.embedder;
  this.migration = null;
}
```

## Complexity

Let `D` be the number of documents, `T` their total text length, `C` the stored chunks and `E` the texts that need embedding.

- **diff:** O(T) to hash every document. That's unavoidable without change timestamps from the source.
- **sync:** O(T + C) CPU, plus ⌈E / maxBatch⌉ embed calls (twice during a migration).
- **migrateStep:** O(C log C) to find pending chunks in this simple version, plus the embed calls. A real system would track pending ids in a queue or a database column.
- **Space:** O(C × dimension), doubled during a migration.

## Common mistakes

1. Re-embedding every chunk of a changed document instead of only the changed chunks.
2. Reusing vectors by chunk id, which breaks when content shifts.
3. Deleting before embedding, so a failed embed leaves holes in the index.
4. Forgetting stale chunks when a document gets shorter, so deleted text is still retrievable (and can leak removed content).
5. Treating "not in this batch" as "deleted" when the source sends partial updates. `diff` here assumes the full set of documents. Partial syncs need explicit delete events.
6. Mixing vectors from two embedding models in one index during a migration.
7. Cutting over while chunks are still pending, so some documents become unfindable.
8. Not including the model name with stored vectors, which makes it impossible to tell which chunks still need migrating.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| sha256, chunkText | Helpers are exact (known SHA-256 test vector). |
| first sync stores chunks with id, hash, model | The stored shape. |
| added / changed / deleted / unchanged | Change detection against the last sync. |
| diff is pure | Planning has no side effects. |
| duplicate ids | Input validation. |
| unchanged docs not re-embedded | The basic saving. |
| only changed chunks re-embedded | Chunk-level reuse (`embeddedChunks: 1, reusedChunks: 2`). |
| shrinking / deleting removes stale chunks | No ghost content left in the index. |
| reuse across documents, duplicates once | Content-hash reuse and in-sync dedupe. |
| batches of maxBatch | Provider limits are respected. |
| atomic on failure | A failed embed changes nothing. |
| wrong number of vectors | Loud failure on a broken embedder. |
| migration validation | Start/cutover guards. |
| migrateStep order, reads stay on v1 | Backfill in batches with no mixed reads. |
| cutover swaps everything | All-at-once switch. |
| dual write during migration | New and changed content never adds to the backlog; deletes hit both indexes. |
| after cutover, new model used | The new embedder is now active. |

## How to test

```bash
cd practice/ai
npm test -- 020
npx vitest 020                  # watch mode
npx vitest run 020 -t "L2"      # one level
npm run test:solution -- 020
```

## Follow-up questions to expect

- **"Where does this state live in production?"** In a database table: `doc_id, doc_hash, chunk_id, chunk_hash, model, vector` (for example Postgres with pgvector). The diff becomes a query, and the commit becomes a transaction. In a separate vector database, write the new vectors first, then the metadata row, and run a cleanup job for orphans.
- **"How do you detect changes without reading every document?"** Use the source's change feed or timestamps: Google Drive and Notion offer change APIs or last-edited timestamps, databases have change-data-capture, and S3 has ETags and event notifications. Hashing then confirms the content really changed.
- **"How would you run the migration at scale?"** As a background job that processes pending chunks in batches, respecting the embedding provider's rate limits, with progress stored so it can resume after a crash. Before cutover, run your retrieval evaluation set against the shadow index and compare recall with the old one.
- **"How do you roll back if v2 is worse?"** Keep the v1 vectors for a while after cutover, and make cutover a pointer switch (an alias or a config flag) rather than a destructive overwrite. Vector databases support this with collection aliases (for example in Qdrant) or by querying a different index name.
- **"What about deletes for compliance?"** A deleted document must disappear from the index, caches, and any backups within your policy window. Track chunk ids per document (as here) so a delete is exact, and remember that semantic caches can hold answers that quote deleted text.
