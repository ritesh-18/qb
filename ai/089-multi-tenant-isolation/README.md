# 089 · Multi-Tenant RAG Isolation

**Topic:** multi-tenancy in RAG · **Why it matters:** a B2B RAG product stores many customers' documents, often in one vector database. Returning one customer's document to another is the worst bug such a product can have. It's a data breach, not a wrong answer.

Build a tenant-scoped document store on top of a vector index, with per-tenant quotas, a guard that refuses to return another tenant's data even when the index is buggy, and an audit log. The embedder, clock and index are injectable. Write your code in `src/index.ts`.

```bash
npm test -- 089
npm run test:solution -- 089
```

---

## L1 · Tenant-scoped store

```ts
const store = new TenantStore({ embed });
const acme = store.forTenant('acme');
acme.upsert('handbook', 'Leave policy: 24 days...');
acme.search('how many leave days', 3); // [{ id: 'handbook', text: '...', score: 0.87 }]
store.forTenant('globex').search('leave', 3); // [] — never sees acme's docs
```

- `InMemoryIndex` implements `VectorIndex`:
  - `upsert(key, tenantId, vector)` stores or replaces. `remove(key)` deletes.
  - `query(vector, k, { tenantId })` considers **only** that tenant's items, scores them by cosine similarity (0 if either vector is all zeros), sorts by score descending then key ascending, and returns the top `k` as `{ key, tenantId, score }`.
- `new TenantStore({ embed, now?, index?, defaultQuota? })`. `index` defaults to a new `InMemoryIndex`. `now` defaults to `Date.now`.
- `forTenant(tenantId)` returns a handle bound to that tenant. The tenant id must match `^[a-z0-9-]{1,64}$`, otherwise throw an `Error` whose message contains `"tenant"`.
- Handle methods:
  - `upsert(id, text)`: embed and store under index key `` `${tenantId}/${id}` ``, replacing any doc with that id **in this tenant**.
  - `get(id)` → `{ id, text }` or `undefined`. `delete(id)` → `true` if it existed. `count()`.
  - `search(query, k)`: `k` must be a positive integer, otherwise `RangeError`. Returns `{ id, text, score }[]` from the index query.
- The same `id` in two tenants are two separate documents.

## L2 · Per-tenant quotas

- `Quota = { maxDocs, maxQueriesPerMinute }`. Both default to `Infinity`. `defaultQuota` sets values for every tenant. `setQuota(tenantId, partialQuota)` overrides values for one tenant.
- `upsert` of a **new** id when the tenant already has `maxDocs` docs throws `QuotaError` with `kind: 'docs'`. Updating an existing id is always allowed.
- `search` uses a **sliding one-minute window**: count this tenant's searches with timestamp `> now - 60_000`. If that count is already `>= maxQueriesPerMinute`, throw `QuotaError` with `kind: 'queries'` (and don't record the rejected search). Otherwise record `now()` and run the search.
- Quotas are per tenant: one tenant hitting its limit never affects another.

## L3 · Cross-tenant leak protection and audit

- **Never trust the index filter alone.** After `index.query`, check every hit: its `tenantId` must be this tenant, its key must start with `` `${tenantId}/` ``, and the doc must exist in this tenant's store. If any hit fails, record a `leak_blocked` audit event with `detail` = the hit's key, and throw `IsolationError`. Return nothing.
- `auditLog(tenantId?)` returns copies of the events, optionally only one tenant's, in order. Each event is `{ at: now(), tenantId, action, detail? }`:

  | action | when | detail |
  | --- | --- | --- |
  | `upsert` | after a successful upsert | the doc id |
  | `delete` | after deleting an existing doc | the doc id |
  | `search` | after a successful search | returned ids joined with `,` |
  | `quota_denied` | when a `QuotaError` is thrown | `'docs'` or `'queries'` |
  | `leak_blocked` | when a foreign hit is caught | the index key |
  | `purge` | after `purgeTenant` | number of docs removed, as a string |

- `purgeTenant(tenantId)` removes all that tenant's docs from the store and the index, clears its query window, audits `purge`, and returns how many docs it removed.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
