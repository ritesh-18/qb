# 042 · Semantic Cache: Solution and analysis

## Why interviewers ask this

- **It's one of the first cost levers in any LLM product.** Support bots, internal Q&A tools and search assistants get the same questions again and again. A cache in front of the model cuts cost and latency for those repeats. Open-source tools such as GPTCache and the semantic caching features in gateways (Redis, Cloudflare AI Gateway and others) exist because teams keep building this.
- **It tests judgment, not only code.** A semantic cache is a deliberate trade: you accept the risk of a slightly wrong answer in exchange for speed. Interviewers want to hear where that risk comes from (threshold, model mix-ups, stale answers, cached refusals) and how you limit it.
- **It's a clean LLD exercise:** a map, a similarity search, an injected embedder and clock, and counters.

**What's expected from a 2-year AI engineer:** get the key right (normalized prompt **plus** model), do cosine similarity correctly, keep exact hits cheap, and name the production risks without being prompted: stale entries, poisoning, and leaking answers across models or users.

## The key idea

Two lookup paths, cheapest first:

```
prompt ──normalize──► exact key (model + text) ──hit──► return (no embedding call)
                              │ miss
                              ▼
                      embed(normalized prompt)
                              │
              compare with every entry of the SAME model
                              │
              best similarity >= threshold ? ──yes──► semantic hit
                              │ no
                              ▼
                            miss → caller calls the LLM, then set(...)
```

Cosine similarity measures the angle between two vectors: 1 means the same direction, 0 means unrelated. Embedding models place questions with the same meaning close together, so "What is the capital of France?" and "What's France's capital city?" score high.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Exact cache | Key = `model + "\0" + normalize(prompt)`. Normalizing raises the hit rate with no risk. |
| L2 | Semantic lookup | Exact path first and no embed call on exact hits. Compare only within the same model. Threshold is inclusive. |
| L3 | TTL, guard, stats | Expire lazily on access. Refuse errors, empty answers and refusals. Count every lookup once. |

**Why the model is part of the key.** A small model's answer is not a valid answer for a request that asked for the large model. The same applies to anything else that changes the output: the system prompt, temperature, tools and, in a multi-tenant app, the tenant or user. A real key is a hash of all of these. Forgetting the tenant is how one customer's private answer gets served to another.

**Choosing the threshold.** Too low and "How do I cancel my order?" returns the answer to "How do I place an order?". Too high and you only get exact repeats. There's no universal number. You pick it per embedding model by labelling pairs of real queries as "same answer / different answer" and choosing the threshold that keeps wrong hits acceptably rare. Say this in the interview instead of quoting a magic value.

**Why refusals are dangerous to cache.** If the model once refused a harmless question (a false refusal) or a request failed and returned an error string, caching it turns a one-off glitch into the answer for every similar question until the TTL runs out. This is "cache poisoning". The guard is cheap: don't store errors, empty strings or refusal-shaped answers. A refused `set` must not overwrite a good existing entry.

**Lazy expiry.** We check `now() - createdAt >= ttlMs` when we touch an entry and delete it then. No background timer means no leaked intervals in tests or serverless functions. Real stores like Redis do the same, plus a periodic sweep.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The lookup:

```ts
lookup(prompt: string, model: string): LookupResult | undefined {
  const normalized = normalizePrompt(prompt);
  const k = keyOf(model, normalized);
  const exact = this.entries.get(k);
  if (exact && this.expired(exact)) this.entries.delete(k);
  else if (exact) {
    this.counters.exactHits++;
    return { response: exact.response, kind: 'exact', similarity: 1 };
  }

  if (this.embed) {
    const q = this.embed(normalized);
    let best: Entry | undefined;
    let bestSim = -Infinity;
    for (const [key, e] of this.entries) {
      if (this.expired(e)) { this.entries.delete(key); continue; }
      if (e.model !== model || !e.vector) continue;
      const sim = cosineSimilarity(q, e.vector);
      if (sim > bestSim) { bestSim = sim; best = e; } // strict '>' keeps the oldest on ties
    }
    if (best && bestSim >= this.threshold) {
      this.counters.semanticHits++;
      return { response: best.response, kind: 'semantic', similarity: bestSim };
    }
  }
  this.counters.misses++;
  return undefined;
}
```

The guard:

```ts
const REFUSAL = /^\s*(i'm sorry|i am sorry|i cannot|i can't|i can not|as an ai)\b/i;

private isCacheable(response: string, meta: SetMeta): boolean {
  if (meta.error) return false;
  if (response.trim() === '') return false;
  return !REFUSAL.test(response);
}
```

## Complexity

- `get`/`lookup` exact hit: O(L) to normalize a prompt of length L, then O(1) map lookup.
- Semantic lookup: one embed call plus O(N × d) for N entries of dimension d. That's a linear scan, fine for thousands of entries. Beyond that you use an approximate nearest-neighbour index (HNSW, IVF) in a vector database.
- `set`: O(L) plus one embed call when an embedder is configured.
- Space: O(N × d) for the vectors plus the responses.

## Common mistakes

1. Leaving the model (or system prompt, or tenant) out of the key, so answers leak across configurations or customers.
2. Calling the embedder on every lookup, even exact hits. That adds an API call and latency to the fastest path.
3. Comparing raw prompts in the semantic path but normalized prompts in the exact path, so the same text gets different vectors.
4. Caching errors and refusals, which poisons the cache until the TTL ends.
5. Letting a rejected `set` delete or overwrite the good entry that was already there.
6. Dividing by zero in cosine similarity for an all-zero vector, which gives `NaN`, and `NaN >= threshold` is silently false everywhere.
7. Counting a lookup twice (once in `lookup`, once in `get`), which inflates the hit rate.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| normalizes case and whitespace | The exact path is forgiving about formatting. |
| keys by model too | No cross-model answers. |
| overwrites the same key | One entry per key, latest wins. |
| cosineSimilarity edge cases | Zero vectors give 0, mismatched dimensions fail loudly. |
| semantic hit at/above threshold, miss below, inclusive boundary | The threshold rule is exact. |
| exact hits skip the embedder | The cheap path stays cheap. |
| never a semantic hit from another model | Model isolation also applies to similarity search. |
| picks the most similar entry | Best match, not first match. |
| TTL expiry (exact and semantic) | Stale answers are never served, at the exact boundary. |
| guard rejects errors, empty and refusals; refusal doesn't overwrite | Cache poisoning is blocked. |
| stats | Every lookup is counted once; hit rate is correct. |

## How to test

```bash
cd practice/ai
npm test -- 042
npx vitest 042                  # watch mode
npx vitest run 042 -t "L2"      # one level
npm run test:solution -- 042
```

## Follow-up questions to expect

- **"How would you scale this past a few thousand entries?"** Move vectors into a vector index (HNSW in pgvector, Redis, Qdrant and so on) and keep responses in a key-value store. Partition the index by model and tenant so a search never crosses them.
- **"How do you pick and monitor the threshold?"** Label real query pairs, choose the threshold offline, then sample semantic hits in production and have people or an LLM judge check that the cached answer fits the new question. Alert if the wrong-hit rate rises.
- **"When should you not use a semantic cache?"** For personalised answers, anything time-sensitive (prices, stock, news), answers that depend on retrieved documents that change, and high-temperature creative output where users expect variety.
- **"How do you invalidate entries when the prompt or model changes?"** Put a version (system prompt hash, model version) into the key. Bumping the version makes old entries unreachable, and the TTL cleans them up.
- **"What about privacy?"** Cached responses can contain personal data. Scope the cache per tenant or user, don't cache conversations with personal details, and keep TTLs short enough to respect deletion requests.
