# 009 · In-Memory Vector Store

**Topic:** vector databases, retrieval · **Why it matters:** Pinecone, Qdrant, Weaviate, pgvector and Chroma all offer the same core API: upsert vectors with metadata, search with filters, delete, and isolate tenants. Building a small one shows you understand what you're paying for.

Build a brute-force vector store with metadata filters, updates, JSON persistence and namespaces. Write your code in `src/index.ts`.

```bash
npm test -- 009
npm run test:solution -- 009
```

---

## L1 · Add and search

```ts
const store = new VectorStore({ dim: 3 });
store.add({ id: 'a', vector: [1, 0, 0], metadata: { lang: 'en' } });
store.add({ id: 'b', vector: [0, 1, 0] });
store.search([1, 0.1, 0], 1); // [{ id: 'a', score: 0.995, metadata: { lang: 'en' } }]
```

- `new VectorStore({ dim })`. `dim` must be an integer ≥ 1, otherwise `RangeError`. Expose `dim`.
- `add({ id, vector, metadata? })`. Metadata values are strings, numbers or booleans. Throw an `Error` containing `exists` if the id is already in the store. Throw a `RangeError` if the vector has the wrong length or contains `NaN` or `Infinity`.
- `search(vector, k): { id, score, metadata }[]`: cosine similarity, best first, at most `k` results (`k <= 0` gives `[]`). **Equal scores are ordered by id** (string comparison). The query is validated like a stored vector.
- `count()`: the number of records.
- The store must **copy** vectors and metadata on the way in and on the way out. Changing an array you passed in, or a result you got back, must not change the store.

## L2 · Metadata filters

```ts
store.search(q, 5, { filter: { lang: 'en', year: { $gte: 2022, $lt: 2024 } }, minScore: 0.5 });
```

- `search(vector, k, { filter?, minScore? })`. A filter maps field names to conditions, and **every** field must match (AND).
- A condition is either a plain value (shorthand for `$eq`) or an object with any of: `$eq`, `$ne`, `$in` (an array of values), `$gt`, `$gte`, `$lt`, `$lte`. All operators in one object must match.
- A **missing** field matches nothing, except `$ne`, which matches it.
- Range operators only match when the value and the argument have the same type (`2021 > '2000'` is `false`).
- An unknown operator throws an `Error` containing `operator`. `$in` with a non-array argument throws an `Error`.
- Apply the filter **before** taking the top k, so a filtered search still returns up to `k` results.
- `minScore`: drop results with a score below it.
- Also export `matchesFilter(metadata, filter): boolean`.

## L3 · Update, delete, persist, multi-tenant

- Every record may have a `namespace` (default `'default'`). Ids are unique **per namespace**. `search(..., { namespace })` only searches that namespace (default `'default'`). `count(namespace = 'default')`.
- `get(id, namespace?)`: a copy of `{ id, vector, metadata, namespace }` (with `metadata` as `{}` if none was given), or `undefined`.
- `upsert(record)`: insert, or replace the vector and metadata if the id exists.
- `delete(id, namespace?)`: returns `true` if something was removed. A namespace with no records left disappears.
- `namespaces()`: the names of namespaces that have records, sorted.
- `toJSON(): string` and `static fromJSON(json): VectorStore`. The JSON includes `version: 1`, `dim` and every record with its namespace and **original** vector. A store loaded from JSON must return exactly the same search results. `fromJSON` throws an `Error` containing `version` for any version other than `1`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
