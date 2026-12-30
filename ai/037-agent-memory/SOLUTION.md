# 037 · Long-term agent memory: Solution and analysis

## Why interviewers ask this

- **Memory is one of the first things product teams add to an assistant.** ChatGPT's memory, Claude's project knowledge and libraries such as Mem0 or LangGraph's memory store all solve the same problem: remember facts about a user across sessions and bring back only the relevant ones.
- **It tests embeddings in practice.** Can you compute cosine similarity, rank results, and explain what a score of 0.9 means? Many candidates have used a vector database but never written the ranking themselves.
- **It tests judgement about data.** Memory stores personal data for a long time. Interviewers want to hear about stale facts, duplicates, deletion requests (GDPR's "right to be forgotten", India's DPDP Act), and keeping emails and phone numbers out of third-party APIs.

**What they expect from a 2-year AI engineer:** a correct top-k recall (L1), a sensible update policy for duplicates and old facts (L2), and clear thinking about expiry and PII (L3). Say that in production you'd use a vector database and a provider's embedding model, and that this code is the logic that sits around it.

## The key idea

A memory is a list of `(text, vector, timestamps)`. Recall is "embed the query, score every fact, take the top k". Everything else is a **policy** layered on top of that loop:

```
remember(text) ──redact──▶ embed ──▶ most similar live fact?
                                         │
                       sim ≥ 0.9 ────────┼──────── sim < 0.9
                    update that fact     │      add new fact m{n}
                                         ▼
recall(q, k)   ──redact──▶ embed ──▶ score = cosine × decay ──▶ sort ──▶ top k
                                      (skip expired facts)
```

Cosine similarity measures the angle between two vectors: `dot(a, b) / (|a| × |b|)`. 1 means the same direction, 0 means unrelated. It ignores length, so a long text and a short text about the same thing still match.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Store, recall top k | Brute-force cosine over all facts; stable tie-break by insertion order. |
| L2 | Dedupe and decay | Merge into the most similar fact if similarity ≥ threshold, and the newer text wins; exponential half-life decay on `updatedAt`. |
| L3 | Forget, TTL, PII | Expired facts are hidden lazily and deleted by `sweep`; redact before the embedder, not after. |

### Why the newer text wins a merge
Two near-identical facts usually mean the user restated or corrected something: "I live in Delhi" and later "I live in Delhi now, near Saket". Keeping the latest wording is the simple default. Real systems (Mem0 is a good example) go further and ask an LLM to decide between **add, update, delete or ignore** for each new fact, because "I moved to Pune" contradicts "I live in Delhi" while having a lower similarity than a duplicate. Mention this; it's what interviewers want to hear next.

### Why decay uses `updatedAt`
A fact that was just confirmed is fresh, even if it was first stored a year ago. Decay on `createdAt` would punish facts the user keeps repeating. The half-life form `0.5 ^ (age / halfLife)` is easy to explain: after one half-life a fact counts half as much.

### Why redact before embedding
Once text is sent to an embedding API it has left your system. If you redact only before storage, the email address has still gone to a third party and may sit in their logs. The same goes for the vector: embeddings can be partly inverted back to text, so treat vectors as sensitive data too.

### Lazy expiry
Expired facts are filtered out on every read (`now() >= expiresAt`), so correctness never depends on a background job. `sweep()` is the cleanup job that frees memory. Databases such as Redis work the same way: lazy checks on read plus a periodic sweep.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core:

```ts
async remember(text: string, opts: { ttlMs?: number } = {}) {
  if (text.trim() === '') throw new TypeError('fact text must not be empty');
  const clean = this.redact(text);           // before the text leaves the process
  const vector = await this.embed(clean);
  const now = this.now();
  let best: Entry | undefined, bestSim = -Infinity;
  for (const e of this.live(now)) {          // expired facts never absorb new ones
    const s = cosine(vector, e.vector);
    if (s > bestSim) { bestSim = s; best = e; }
  }
  if (best && bestSim >= this.threshold) {
    best.text = clean; best.vector = vector; best.updatedAt = now;
    return { id: best.id, merged: true };
  }
  const id = `m${this.nextId++}`;
  this.entries.set(id, { id, text: clean, vector, createdAt: now, updatedAt: now, /* ... */ });
  return { id, merged: false };
}

async recall(query: string, k: number) {
  if (k <= 0 || this.entries.size === 0) return [];
  const qv = await this.embed(this.redact(query));
  const now = this.now();
  return this.live(now)
    .map((e) => {
      let score = cosine(qv, e.vector);
      if (this.halfLifeMs !== undefined) score *= Math.pow(0.5, (now - e.updatedAt) / this.halfLifeMs);
      return { e, score };
    })
    .sort((a, b) => b.score - a.score || a.e.seq - b.e.seq)
    .slice(0, k)
    .map(({ e, score }) => ({ id: e.id, text: e.text, score }));
}
```

## Complexity

With n facts of dimension d:

- **remember:** one embedder call plus O(n × d) to find the most similar fact.
- **recall:** one embedder call plus O(n × d) to score and O(n log n) to sort. A heap of size k makes it O(n log k).
- **forget, get:** O(1) with a `Map`. **sweep, size:** O(n).
- **Space:** O(n × d). With 1536-dimension float vectors, that's about 6 KB per fact as `Float32Array`, more as JavaScript `number[]`.

Past tens of thousands of facts per user, use an approximate nearest neighbour index (HNSW in pgvector, Qdrant, Pinecone and others) and filter by `userId`.

## Common mistakes

1. Using the dot product without normalising. Longer texts get bigger vectors and win every ranking.
2. Dividing by zero for an all-zero vector and returning `NaN`, which breaks sorting silently.
3. Adding every fact without deduping. After a month the top k is five copies of "user likes coffee".
4. Merging into an expired fact, which brings deleted data back to life with a new expiry.
5. Redacting after embedding, so PII has already gone to the embedding provider.
6. Decaying on `createdAt`, which punishes facts the user keeps confirming.
7. Running a background job as the only expiry mechanism, so expired data is visible until it runs.
8. Unstable sorting for equal scores, which makes tests and user experience flaky.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| cosine edge cases | Zero vectors give 0, mismatched dimensions fail loudly. |
| ids and ranking | Basic top-k is right and `size` counts facts. |
| equal scores keep insertion order | Deterministic tie-break. |
| k ≤ 0 or empty store | No wasted embedder calls, no crashes. |
| rejects empty facts | Input validation with a specific error class. |
| near-duplicate merges, newer text wins | The update policy, and that `createdAt` is kept. |
| below threshold stays separate; configurable threshold | The threshold is `≥`, and it's an option. |
| recency decay | Exact half-life maths, and that a fresher fact can win. |
| forget | Deletion works and is idempotent. |
| expiry and sweep | Lazy hiding at exactly `expiresAt`, and real deletion. |
| no merge into an expired fact | Dedupe only looks at live facts. |
| redactPII | Emails and phone numbers masked, ages untouched. |
| embedder sees redacted text | The privacy guarantee is about what leaves the process. |
| custom redactor | The policy is injectable. |

## How to test

```bash
cd practice/ai
npm test -- 037
npx vitest 037                  # watch mode
npx vitest run 037 -t "L2"      # one level
npm run test:solution -- 037
```

## Follow-up questions to expect

- **"How do you handle contradictions, like 'I moved to Pune'?"** Similarity alone won't catch them, because the new fact isn't a near-duplicate. Retrieve the top few related facts and ask an LLM to choose add, update, delete or ignore for each. Keep the old version with a `supersededBy` link for audit.
- **"What do you put in memory in the first place?"** Not every message. Run an extraction step after a conversation that pulls out durable facts (preferences, profile, ongoing projects) and skips small talk. Let users see and edit their memories.
- **"How does this scale to millions of users?"** One vector index with a `userId` filter or one namespace per tenant, an ANN index such as HNSW, and a relational table as the source of truth for text, timestamps and deletion.
- **"A user asks you to delete everything. What do you do?"** Delete the rows and vectors, and also anything derived from them: caches, summaries, search indexes and backups within your retention policy. Log the deletion request, not the deleted content.
- **"Is regex redaction enough?"** No. It misses names, addresses and ID numbers such as Aadhaar or PAN in odd formats. Use a dedicated PII detector (Microsoft Presidio, a cloud DLP service, or a small NER model) and treat regex as the last line of defence.
