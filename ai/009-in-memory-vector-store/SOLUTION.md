# 009 · In-Memory Vector Store: Solution and analysis

## Why interviewers ask this

- **It's the database layer of every RAG system.** You'll pick, configure and debug a vector database in almost any AI-engineering job. Knowing the moving parts (records, metadata, filters, namespaces, persistence) helps you choose one and spot its limits.
- **Filters are where retrieval bugs and security bugs live.** "Search only this customer's documents" and "only documents from 2024" are filters. If filtering happens after top-k, users get fewer results than asked for. If tenant isolation is a filter that someone forgets to pass, customers see each other's data.
- **It's a clean LLD exercise:** a clear API, validation, defensive copies, a small query language, and a versioned serialization format.

**What they expect from a 2-year AI engineer:** a correct brute-force search with filters applied before top-k, sensible handling of missing fields and bad input, a real answer to multi-tenancy, and an explanation of when brute force stops being enough.

## The key idea

A vector store is a map from id to `{ vector, metadata }` with a search that:

```
for each record in the namespace:
    skip if the filter doesn't match      ← pre-filter
    score = dot(unit(record), unit(query))
    skip if score < minScore
sort by (score desc, id asc) and take k
```

**Pre-filtering vs post-filtering.** If you take the top 10 by score first and then filter, and only 2 of those 10 are in English, the user gets 2 results even though 50 English documents exist. Filtering first always returns up to k matches. With brute force, pre-filtering is also cheaper, because filtered-out records are never scored. In approximate indexes like HNSW it's harder, and that's a real difference between vector databases.

**Namespaces as separate maps, not a metadata filter.** Tenant isolation is enforced by the data structure: a search physically can't reach another tenant's records, even if someone forgets a filter.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | add + search | Normalize at insert; validate dims and NaN; deterministic tie-break by id; copy in and out. |
| L2 | filters | Small Mongo-style operator set; missing field fails (except `$ne`); unknown operator throws; filter before top-k. |
| L3 | CRUD, JSON, namespaces | Map per namespace; store the original vector for exact round-trips; versioned format. |

**Why does an unknown operator throw?** If `{ $regex: ... }` silently matched everything, a typo in a filter could leak documents the user shouldn't see. Failing loudly is the safe default for anything that controls access.

**Why store the original vector and not only the normalized Float32 one?** So `get` and `toJSON` return what the caller stored, and a reload rebuilds exactly the same normalized vectors, which means exactly the same scores. The cost is memory; a real database would store one copy and document that it normalizes.

**Why a version in the file?** The day you change the format (add a field, switch to binary), old files must either load correctly or fail with a clear error. A version number makes that possible.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The filter logic:

```ts
function test(value: Primitive | undefined, cond: Condition): boolean {
  if (typeof cond !== 'object') return value === cond;
  for (const [op, arg] of Object.entries(cond)) {
    if (!OPS.has(op)) throw new Error(`unknown filter operator: ${op}`);
    if (op === '$ne') { if (value === arg) return false; continue; }
    if (value === undefined) return false;
    // $eq, $in, and the range operators (same type only)...
  }
  return true;
}
```

Search:

```ts
for (const s of this.space(opts.namespace ?? DEFAULT_NS, false)?.values() ?? []) {
  if (opts.filter && !matchesFilter(s.metadata, opts.filter)) continue;
  let score = 0;
  for (let i = 0; i < this.dim; i++) score += s.unit[i]! * q[i]!;
  if (opts.minScore !== undefined && score < opts.minScore) continue;
  out.push({ id: s.id, score, metadata: { ...s.metadata } });
}
out.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
return out.slice(0, Math.max(0, k));
```

The full sort is O(m log m) for m matches. A size-k heap (question 008) makes it O(m log k).

## Complexity

- **add / upsert / delete / get:** O(d) for validation and normalization; O(1) map operations.
- **search:** O(n × (d + f)) for n records in the namespace and f filter fields, plus the sort.
- **toJSON / fromJSON:** O(n × d).
- **Memory:** about n × d × (8 + 4) bytes here, because we keep the original numbers and a Float32 copy.

## Common mistakes

1. Filtering after taking the top k, so filtered searches return too few results.
2. Implementing multi-tenancy as an optional metadata filter. One missing parameter leaks data between customers.
3. Treating a missing metadata field as a match, or comparing `2021 > '2000'` with JavaScript's loose type conversion.
4. Silently ignoring unknown operators.
5. Storing the caller's array directly, so `vector[0] = 100` after `add` changes the index.
6. Returning internal metadata objects, so a caller's `result.metadata.x = ...` changes the store.
7. No version in the persisted format, so a later change breaks every saved file with a confusing error.
8. Letting `NaN` into the index. Every score involving it becomes `NaN`, and sort order becomes unpredictable.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| nearest by cosine | Basic search, scores and metadata. |
| k bounds | `k` larger than the store, and `k = 0`. |
| ties by id | Deterministic order. |
| duplicate, dims, NaN | Validation with the right error types. |
| defensive copies | Callers can't corrupt the store. |
| equality and `$eq` | Shorthand and explicit form. |
| `$in`, ranges, AND | The operator set and combination. |
| missing fields, type mismatch | The tricky semantics. |
| filter before top-k | The pre-filtering rule. |
| minScore | Weak matches dropped. |
| unknown operator | Fails loudly. |
| upsert + get | Replacement keeps the count right; get returns a copy. |
| delete | Returns whether it existed; search updated. |
| namespaces | Isolation, listing, cleanup of empty namespaces. |
| JSON round trip | Identical results after reload, across namespaces. |
| version check | Unknown formats rejected. |

## How to test

```bash
cd practice/ai
npm test -- 009
npx vitest 009                  # watch mode
npx vitest run 009 -t "L2"      # one level
npm run test:solution -- 009
```

## Follow-up questions to expect

- **"When does brute force stop working?"** When n × d per query gets too slow for your latency target, or when the vectors don't fit in memory. Then you move to an approximate index (HNSW in 010, IVF in 011) or a managed vector database. For many internal tools, brute force or pgvector without an index is fine for a surprisingly long time.
- **"How do filters work with HNSW?"** It's harder: a very selective filter can disconnect the graph walk. Databases handle it by filtering during the walk, switching to brute force when the filter is very selective, or building separate indexes per common filter value. Ask your vendor how they do it.
- **"How would you persist this properly?"** An append-only log of upserts and deletes, plus periodic snapshots, so a crash loses nothing and startup is fast. Binary vectors instead of JSON (JSON numbers are large and slow to parse). Or use SQLite or Postgres with pgvector.
- **"How do you delete a user's data (for GDPR or DPDP)?"** Keep a mapping from user to vector ids, or a namespace per user, so you can find and delete everything. Don't forget derived data: caches, backups and logs that contain the text.
- **"Namespace per tenant or one shared index with a tenant filter?"** Namespaces give strong isolation and easy deletion, but many small indexes have overhead. A shared index is cheaper but relies on every query carrying the right filter. Large tenants often get their own namespace, and small ones share.
- **"You change embedding models. What happens?"** Vectors from different models are not comparable. Re-embed everything into a new index, run both side by side, switch reads when the new one is ready, and store the model name with each vector so they never mix.
