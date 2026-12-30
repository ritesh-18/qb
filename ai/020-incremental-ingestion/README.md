# 020 · Incremental Ingestion and Re-indexing

**Topic:** RAG data pipelines · **Why it matters:** re-embedding a whole knowledge base every night is slow and expensive, and switching embedding models without a plan breaks search. Real RAG systems sync only what changed and migrate models safely.

Build an `Ingestor` that keeps an in-memory chunk index in sync with a set of source documents. The embedder is injected (a mock in the tests). Write your code in `src/index.ts`.

```bash
npm test -- 020
npm run test:solution -- 020
```

```ts
type SourceDoc = { id: string; text: string };
type Embedder = { model: string; embed(texts: string[]): Promise<number[][]> };
type StoredChunk = { id: string; docId: string; text: string; hash: string; vector: number[]; model: string };
```

---

## L1 · Hash documents and detect new, changed and deleted

```ts
const ing = new Ingestor({ embedder, chunkSize: 4 });
await ing.sync([{ id: 'a', text: 'hello' }]);     // added: ['a'] → chunks a#0 'hell', a#1 'o'
ing.diff([{ id: 'a', text: 'HELLO' }]);            // { added: [], changed: ['a'], deleted: [], unchanged: [] }
```

- `sha256(text)`: hex SHA-256 of the UTF-8 text (use `node:crypto`).
- `chunkText(text, size)`: consecutive slices of `size` characters; `''` → `[]`. `size` must be a positive integer (`RangeError`).
- `new Ingestor({ embedder, chunkSize = 200, maxBatch = 64 })`. Both numbers must be positive integers (`RangeError`).
- `diff(docs): Diff` compares `docs` (the **full** current set of documents) with the last synced state, using a hash of each document's text: new ids are `added`, different hashes are `changed`, synced ids missing from `docs` are `deleted`, the rest `unchanged`. Each list is sorted. It changes nothing. Duplicate ids in `docs` throw an `Error` containing `"duplicate"`.
- `sync(docs): Promise<SyncReport>` applies the diff: chunk every added or changed doc, embed the chunks, and store them as `StoredChunk`s with id `` `${docId}#${index}` ``, the chunk `hash`, the `vector`, and the embedder's `model`. Remove deleted docs' chunks. The report contains the `Diff` fields plus the counts below.
- `chunks()`: every stored chunk, sorted by id (return copies).
- `activeModel`: the model name of the embedder currently used for the index.

## L2 · Re-embed only what changed

- Unchanged documents are not touched or re-embedded.
- When planning the chunks of added/changed docs, **reuse** the vector of any chunk already in the index with the same content hash (from any document). Only the rest are embedded, each **unique** text once.
- Call `embedder.embed` with batches of at most `maxBatch` texts. If it returns the wrong number of vectors, reject with an `Error` containing `"length"`.
- Chunks of a changed doc that no longer exist (the doc got shorter) are deleted.
- **Atomic:** if embedding fails, `sync` rejects and the index and document state stay exactly as before.
- Report counts:
  - `embeddedChunks`: the number of texts sent to the embedder,
  - `reusedChunks`: the number of planned chunks whose vector was already in the index before this sync,
  - `deletedChunks`: chunk ids that existed before and don't exist after.

## L3 · Embedding-model migration with a dual index

You can't mix vectors from two embedding models in one index: their spaces aren't comparable. Migrate with a **shadow index**:

- `startMigration(newEmbedder)`: begin a migration. Throws an `Error` containing `"already"` if one is running, or `"same model"` if the model name equals the active one.
- `migrateStep(maxChunks)`: re-embed up to `maxChunks` **pending** chunks with the new model into the shadow index, in chunk-id order. A chunk is pending if the shadow has no vector for it, or the shadow vector was made from a different hash. Returns `{ migrated, remaining }`. Throws if no migration is running; `maxChunks` must be a positive integer (`RangeError`).
- While migrating, **reads stay on the old model**: `chunks()` and `activeModel` don't change.
- **Dual write:** a `sync` during a migration embeds new or changed content with **both** models (reusing by hash in each index), and removes deleted chunks from both. So new data never adds to the migration backlog. If either embedder fails, nothing changes.
- `migrationStatus()`: `{ from, to, migrated, total }` (`total` = active chunks, `migrated` = those not pending), or `null` when no migration is running.
- `cutover()`: throws an `Error` containing `"no migration"` if none is running, or `"incomplete"` if any chunk is pending. Otherwise every chunk switches to its new-model vector and model name at once, the new embedder becomes active, and the migration ends.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
