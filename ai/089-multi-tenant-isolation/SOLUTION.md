# 089 · Multi-Tenant RAG Isolation: Solution and analysis

## Why interviewers ask this

- **Every B2B AI product is multi-tenant.** A support bot for 500 companies, an internal-docs assistant sold as SaaS, a legal research tool: all of them keep many customers' documents side by side. The interviewer wants to know that you see a cross-tenant leak as a security incident and design against it from the start.
- **It tests layered defence.** The vector database has a tenant filter, and you should use it. But filters get dropped in refactors, metadata gets mis-tagged during ingestion, and caches get keyed without the tenant. A good design checks again at the boundary and records what happened.
- **It tests fairness.** One customer bulk-uploading a million documents or running a load test must not slow down or block everyone else. That's the "noisy neighbour" problem, and per-tenant quotas are the first answer.

**What they expect from a 2-year AI engineer:** a store where the tenant is fixed by the handle, not passed per call (L1), per-tenant quotas with a correct sliding window (L2), and a post-query check plus an audit trail (L3). Then the production options: a namespace per tenant, a collection per tenant, or a shared collection with a filter, and the trade-offs between them.

## The key idea

The tenant is part of **who is asking**, not part of **what is asked**. Bind it once, then check it at every boundary.

```
request (auth → tenant 'globex')
   │
   ▼
forTenant('globex')  ── handle with the tenant fixed; no method takes a tenant id
   │ search('a', 5)
   ▼
quota check (globex's own window) ──▶ index.query(v, 5, { tenantId: 'globex' })
                                              │  ← filter may be buggy
                                              ▼
                   verify each hit: tenantId === 'globex' && key starts with 'globex/' && doc exists
                                              │ fail → audit leak_blocked, throw IsolationError
                                              ▼
                                       results + audit 'search'
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Tenant handles, scoped search | Tenant bound in a closure. Key `tenant/id`, where `/` can't appear in a tenant id. Filter before top-k. |
| L2 | Quotas | Per-tenant overrides on top of defaults. Updates don't count against `maxDocs`. Sliding window log per tenant. |
| L3 | Leak guard, audit, purge | Verify every hit after the index. Fail closed. Append-only log that returns copies. Purge removes data from both store and index. |

### Why the key format matters
If tenant ids could contain `/`, tenant `a` with doc `b/c` and tenant `a/b` with doc `c` would both have key `a/b/c`, and one could overwrite or read the other. Restricting tenant ids to `[a-z0-9-]` makes the key unambiguous. This kind of bug is common wherever keys are built by joining strings, including cache keys.

### Why filter before top-k
If you take the global top 5 and then filter by tenant, a small tenant can get zero results because big tenants' documents filled the top 5. Real vector databases offer pre-filtering for this reason. The `InMemoryIndex` test checks it.

### Why fail closed on a leak
When a foreign hit appears, something upstream is broken. Dropping that hit and returning the rest hides the bug. Throwing makes it visible, and the audit event tells you exactly which key leaked. For a security property, loud failure is the right default.

### Why a sliding window
A fixed window ("count per calendar minute") lets a tenant send twice the limit across a minute boundary. A sliding log of timestamps is exact. It uses memory per request, which is fine at these limits. A token bucket is the usual choice at higher volumes.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core:

```ts
forTenant(tenantId: string): TenantHandle {
  this.checkTenant(tenantId);
  return {
    tenantId,
    upsert: (id, text) => this.upsert(tenantId, id, text),
    search: (q, k) => this.search(tenantId, q, k),
    // ...
  };
}

// in search(), after the index query:
for (const h of hits) {
  const id = h.key.startsWith(prefix) ? h.key.slice(prefix.length) : undefined;
  const text = id === undefined ? undefined : mine?.get(id);
  if (h.tenantId !== tenantId || id === undefined || text === undefined) {
    this.log(tenantId, 'leak_blocked', h.key);
    throw new IsolationError(`index returned a result outside tenant ${tenantId}`);
  }
  out.push({ id, text, score: h.score });
}
```

## Complexity

With `N` docs in the index, `n` docs for one tenant, `d` dimensions:

- `upsert` / `delete`: one embed plus O(1) map work.
- `search` with `InMemoryIndex`: O(N) to filter plus O(n × d) to score plus O(n log n) to sort. A real index (HNSW with filters, or one namespace per tenant) makes this sub-linear.
- Quota check: O(queries in the last minute) for the sliding log.
- `purgeTenant`: O(n). `auditLog`: O(events). The audit log grows forever here. Real systems ship it to append-only storage.

## Common mistakes

1. Passing `tenantId` as a parameter on every call, taken from the request body. One forgotten check and a user can read another tenant's data by changing a field.
2. Building keys by joining strings with a separator that can appear in the parts.
3. Filtering after taking the global top-k, so small tenants get empty results.
4. Trusting the vector database filter alone, with no second check and no tests for it.
5. Sharing caches (semantic cache, embedding cache, prompt cache) without the tenant in the cache key. This is one of the most common real leaks.
6. Global rate limits instead of per-tenant ones, so one customer's spike blocks everyone.
7. Deleting documents from the store but not from the index (or the reverse). "Deleted" data then still shows up in search results, which also breaks deletion requests under privacy law.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| each tenant sees only its own docs | Basic isolation. |
| same id in two tenants | Keys are scoped; delete in one doesn't touch the other. |
| ranking and top k | Search works. |
| upsert replaces, delete, count | Lifecycle. |
| invalid tenant ids, bad k | `/`, uppercase and empty ids are refused. |
| index filters before top-k | Small tenants aren't starved. |
| maxDocs with updates and deletes | Quota counts distinct docs. |
| sliding window boundary at 60,000 ms | Exact window rule. |
| noisy neighbour | Quotas are per tenant. |
| setQuota override | Plans per tenant. |
| leaky index caught and audited | Defence in depth, fail closed. |
| audit events in order with time | The audit trail is complete. |
| tenant filter and quota_denied | Denials are visible. |
| audit returns copies | History can't be edited by callers. |
| purgeTenant | Full removal from both layers, only for that tenant. |

## How to test

```bash
cd practice/ai
npm test -- 089
npx vitest 089                  # watch mode
npx vitest run 089 -t "L2"      # one level
npm run test:solution -- 089
```

## Follow-up questions to expect

- **"Shared collection with a filter, or one collection per tenant?"** Separate namespaces or collections give the strongest isolation and easy deletion, but many vector databases have limits or overhead per collection, so they suit hundreds of tenants better than millions. A shared collection with a tenant filter scales to many small tenants but depends on the filter being right. A common hybrid: big customers get their own namespace, small ones share. Pinecone namespaces, Weaviate multi-tenancy and Qdrant payload filters all support these patterns.
- **"How would you test isolation in CI?"** Create two tenants with distinctive "canary" documents, run many searches from each (including queries designed to match the other's canaries), and assert nothing foreign comes back. Run it against the real index and the caches, not only mocks. Inject a broken filter, as the L3 test does, to prove the guard works.
- **"What else besides search can leak?"** Caches without the tenant in the key, shared conversation memory, logs and traces sent to a shared tool, evaluation datasets built from production data, and fine-tuning on mixed customer data.
- **"How do you handle per-tenant encryption?"** Encrypt document text with a per-tenant key from a key management service. Deleting the key makes the data unreadable even in backups ("crypto-shredding"). Embeddings are usually stored unencrypted for search, and they can leak some information about the text, so protect them too.
- **"What belongs in the audit log?"** Who (tenant and user), what action, which documents, when, and the outcome, including denials. Keep it append-only and separate from application data, and avoid storing document text or query text if it might be sensitive.
