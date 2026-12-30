# 25 · Enterprise RAG search platform (multi-tenant)

**Asked at:** Glean, Microsoft (Copilot), Google (Vertex AI Search), Atlassian, Salesforce, Freshworks, Zoho, and most AI engineer or AI-platform roles · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

A company uses Google Drive, Confluence, Slack, Jira, SharePoint and a ticketing tool. An employee asks: "What is our leave policy for interns in Bengaluru?" or "Why did the payments outage on 12 March happen?" The system should find the right passages across all those tools, generate a clear answer with an LLM, and **cite its sources**. It must never show someone a document they are not allowed to see.

You are building this as a **platform** for many customer companies (tenants), each with their own data, connectors and permissions.

**RAG** (retrieval-augmented generation) means: retrieve relevant text from your own data, put it in the prompt, and let the LLM answer using that text. It reduces made-up answers (hallucinations) and lets the model use private, current information it was never trained on.

The interviewer wants to see that you can design:

- **Ingestion:** connectors that pull documents, keep them in sync, and parse many formats.
- **Chunking and embeddings:** splitting documents into pieces and turning them into vectors (lists of numbers that capture meaning).
- **Hybrid retrieval:** combining keyword search (BM25) and vector search, then **re-ranking**.
- **Permission-aware search:** the hardest and most important part in enterprise.
- **Multi-tenancy:** isolation, noisy neighbours, per-tenant cost.
- **Generation with citations,** and how to **evaluate** quality.
- Freshness, deletions, and cost.

## 1. Clarify requirements

### Questions to ask

| Question | Why it matters |
|---|---|
| Which sources? Drive, Confluence, Slack, Jira, SharePoint, email, databases? | Each connector has its own API, rate limits and permission model. |
| How many tenants and how big is the largest? | A 50-person startup vs a 2-lakh-employee bank. |
| How fresh must results be? | Minutes vs hours changes the sync design. |
| Must results respect source permissions exactly? | Almost always yes. Drives the design. |
| Answer generation, or just search results? Both? | Generation adds LLM cost and latency. |
| Data residency, compliance (SOC 2, ISO 27001, India DPDP Act, GDPR)? | Where data is stored and which LLM can see it. |
| Can we send customer data to a third-party LLM API, or must it be self-hosted? | Changes the inference design. |
| Languages? | Embedding models differ in multilingual quality. |

### Functional requirements

1. Tenant admin connects sources with OAuth or service accounts; selects what to index.
2. Content is ingested, kept in sync (adds, edits, deletes, permission changes).
3. Users ask questions in natural language and get: an answer with inline citations, and a list of source results.
4. Users only ever see content they can access in the source system.
5. Filters: source, date range, author, space or channel.
6. Feedback (helpful or not) on answers.
7. Admin console: connector health, usage, cost.

### Non-functional requirements

| Property | Target |
|---|---|
| Search latency | Results in under 800 ms at p95. |
| Answer latency | First token of the answer in under 2.5 s; full answer streams. |
| Freshness | New or edited content searchable within 15 minutes (5 for some sources); permission removals applied within minutes. |
| Security | Zero cross-tenant leakage. Zero unauthorised documents in results or answers. |
| Availability | 99.9%. |
| Scale | 5,000 tenants; largest tenant 5 crore documents. |
| Cost | Per-tenant cost visible and controllable. |

### Out of scope

- Training custom LLMs.
- Agents that take actions in source systems (mention as extension).
- The details of each third-party API.

## 2. Back-of-the-envelope estimates

All numbers are **assumptions**.

### Corpus

- 5,000 tenants. Most are small; size follows a long tail.
- Total documents across all tenants: 200 crore (2 billion) items (files, pages, messages, tickets).
- Average text per item after parsing: 4 KB (Slack messages are tiny; PDFs are large).
- Raw text: 2 × 10^9 × 4 KB = **8 TB**.

### Chunks and vectors

- Chunk size about 500 tokens (about 2 KB of English text). Average 2 chunks per document (many are short) = **400 crore (4 billion) chunks**.
- Embedding dimension 768, stored as float32 = 3 KB per vector. 4 × 10^9 × 3 KB = **12 TB** of vectors.
- With 8-bit quantisation: about 3 TB. With product quantisation: much smaller, with some accuracy loss.
- Plus the vector index overhead (graph links in HNSW, maybe 30 to 50% more).
- Plus the keyword (BM25) index, roughly the size of the text: about 8 to 10 TB.

### Ingestion rate

- Assume 2% of documents change per day: 4 crore changes per day ≈ **460 updates per second** average, with bursts (Slack during work hours, bulk imports at onboarding).
- Embedding cost: 4 crore changed docs × 2 chunks × 500 tokens = 4 × 10^10 tokens per day to embed. This needs a dedicated GPU pool or an embedding API budget.
- Initial onboarding of a large tenant (5 crore docs) is the real spike: 10 crore chunks to embed. At, say, 5,000 chunks per second on a GPU pool (assumption), that is about 5.5 hours, before connector API rate limits, which are usually the slower part.

### Query load

- Total users across tenants: 50 lakh. 20% active daily, 5 queries each = 50 lakh queries per day ≈ 58 per second average; business-hours peak (concentrated by time zone) about **400 queries per second**.
- Each query with an answer: retrieval + re-rank + LLM call with about 4,000 input tokens (retrieved passages) and 300 output tokens.
- LLM tokens per day: 50 lakh × 4,300 ≈ 2,150 crore (21.5 billion) tokens. This is the largest running cost, so caching and limits matter.

## 3. API design

### Query

```
POST /v1/tenants/{tenantId}/search
Headers: Authorization: Bearer <user token>
Body:
{
  "query": "leave policy for interns in Bengaluru",
  "mode": "answer" | "results",
  "filters": { "sources": ["confluence", "drive"], "updatedAfter": "2025-01-01" },
  "conversationId": "cv_12"        // optional, for follow-up questions
}

Response (SSE stream for mode=answer):
event: results
data: { "results": [ { "docId": "d_1", "chunkId": "d_1#3", "title": "Intern Handbook 2026",
         "source": "confluence", "url": "https://...", "snippet": "...", "updatedAt": "..." }, ... ] }

event: delta
data: { "text": "Interns in Bengaluru get 1 day of paid leave per month [1]..." }

event: citations
data: { "citations": [ { "marker": 1, "chunkId": "d_1#3" } ] }

event: done
data: { "usage": { "inputTokens": 3820, "outputTokens": 241 } }
```

Results are sent first so the user sees sources while the answer streams.

### Connectors (admin)

```
POST /v1/tenants/{tenantId}/connectors
{ "type": "confluence", "auth": { "oauthCode": "..." }, "scope": { "spaces": ["HR", "ENG"] } }

GET  /v1/tenants/{tenantId}/connectors/{id}/status
  -> { "state": "SYNCING", "docsIndexed": 120345, "lastSyncAt": "...", "errors": 3 }

POST /v1/tenants/{tenantId}/connectors/{id}/resync
```

### Feedback

```
POST /v1/answers/{answerId}/feedback   { "helpful": false, "reason": "outdated source" }
```

## 4. Data model

### Document store (source of truth for parsed content)

**documents** (sharded SQL or a document DB; partition by tenant)

| Field | Notes |
|---|---|
| tenant_id, doc_id | PK. doc_id is stable from the source (e.g. Confluence page id) |
| source, source_url, title, author | |
| mime_type, language | |
| content_hash | Skip re-embedding if unchanged |
| acl | Allowed users and groups (see deep dive 2) |
| source_updated_at, indexed_at | |
| is_deleted | |

**chunks**

| Field | Notes |
|---|---|
| tenant_id, chunk_id | chunk_id = doc_id + "#" + position |
| doc_id | |
| text | Chunk text (or reference to object storage) |
| heading_path | "Handbook > Leave > Interns" for context |
| embedding_version | Which model produced the vector |
| acl_token_ids | Denormalised copy of document ACL for filtering |

**identity_map** per tenant: maps source-system user and group ids to a single tenant-level identity (the same person is `priya@corp.com` in Google, `priya.s` in Jira, and `U0423` in Slack). Also group memberships, synced from the identity provider (Okta, Azure AD, Google Workspace).

### Search indexes

- **Vector index:** per-tenant (or per-tenant-partition) HNSW index with metadata fields `tenant_id`, `acl_token_ids`, `source`, `updated_at`. Options: OpenSearch/Elasticsearch k-NN, Vespa, Weaviate, Qdrant, Milvus, pgvector for small tenants.
- **Keyword index:** BM25 inverted index with the same metadata, for exact terms, codes and names ("JIRA-4521", "Form 16").

Using one engine that supports both (Elasticsearch/OpenSearch or Vespa) simplifies hybrid search and keeps ACL filtering consistent.

**Object storage:** raw files, parsed text, and embedding snapshots for re-indexing.

**Queue/stream:** Kafka topics for document change events and permission change events, partitioned by tenant.

## 5. High-level architecture

```mermaid
flowchart TB
    subgraph Ingestion
      SRC[Sources: Drive, Confluence, Slack, Jira, SharePoint] -->|webhooks + polling| CON[Connector workers per source type]
      CON --> RAW[(Object storage: raw files)]
      CON --> K1[[Kafka: doc changes, by tenant]]
      CON --> K2[[Kafka: permission changes]]
      K1 --> PAR[Parser: PDF, DOCX, HTML, OCR]
      PAR --> CHK[Chunker]
      CHK --> EMB[Embedding service: GPU pool]
      EMB --> IDX[Indexer]
      K2 --> ACL[ACL service: identity map, groups]
      ACL --> IDX
      IDX --> VS[(Hybrid index: vector + BM25<br/>partitioned by tenant)]
      IDX --> DS[(Document and chunk store)]
    end
    subgraph Query
      U[User] --> GW[API gateway: auth, tenant resolution, rate limit]
      GW --> QS[Query service]
      QS --> PERM[Resolve user's ACL tokens]
      PERM --> ACL
      QS --> QR[Query rewrite: follow-ups, spelling]
      QS --> VS
      QS --> RR[Re-ranker: cross-encoder]
      RR --> CTX[Context builder]
      CTX --> LLM[LLM: self-hosted or provider API]
      LLM --> CIT[Citation check and output filter]
      CIT --> U
      QS --> CACHE[(Cache: query embeddings, ACL tokens)]
    end
    QS --> LOG[[Kafka: query logs, feedback]] --> EV[Evaluation and analytics]
```

### Flow 1: ingestion

1. **Connector workers** subscribe to source webhooks where available (Slack events, Google Drive changes) and poll where not (some systems only support "changed since" queries). They respect each source's API rate limits per tenant.
2. Each change produces an event: `{tenantId, docId, op: upsert|delete, sourceUpdatedAt}`. Raw content goes to object storage.
3. **Parser** extracts text and structure (headings, tables, lists) from PDFs, Office files, HTML, and runs OCR on scanned images.
4. **Chunker** splits text into chunks (deep dive 1), keeping heading paths.
5. If `content_hash` is unchanged, skip embedding (often only metadata or permissions changed).
6. **Embedding service** batches chunks and produces vectors.
7. **Indexer** upserts chunks into the hybrid index with ACL tokens and metadata, and deletes old chunks for that document version.
8. **Permission changes** (a page made private, a user removed from a group) take a fast path: update ACL tokens on existing chunks without re-embedding.

### Flow 2: a query

1. Gateway authenticates the user, resolves the tenant, applies per-user and per-tenant rate limits.
2. Query service resolves the user's **ACL tokens**: their user id plus all groups they belong to across sources (cached for a few minutes, invalidated on group changes).
3. For follow-up questions ("what about full-time employees?"), a small LLM call **rewrites** the query using conversation context into a standalone query.
4. **Hybrid retrieval** in the tenant's partition, with ACL filter applied **inside** the search: BM25 top 50 and vector top 50, fused (deep dive 3).
5. **Re-ranker** scores the top ~50 candidates against the query with a cross-encoder model and keeps the best 8 to 10.
6. **Context builder** packs those chunks with their titles, headings, source and date into the prompt, within a token budget.
7. **LLM** generates an answer, instructed to use only the provided sources and cite them with markers. Stream to the user.
8. **Citation check:** verify every citation marker points to a chunk that was actually provided; optionally check the cited text supports the sentence. Strip or flag unsupported claims.
9. Log query, retrieved ids (not content, for privacy) and latency for evaluation.

## 6. Deep dives

### Deep dive 1: chunking and embeddings

Why chunk? Embedding models have input limits, and a vector for a 50-page PDF blurs all its topics together. Smaller chunks give sharper matches; too small and they lose context.

| Strategy | How | Good for |
|---|---|---|
| Fixed size with overlap | 500 tokens, 50 to 100 token overlap | Simple baseline |
| Structure-aware | Split on headings, paragraphs, list items; merge small pieces up to the target size | Docs, wikis, policies |
| Per message / thread | One Slack thread or Jira ticket with comments per chunk | Chat and tickets |
| Table-aware | Keep a table (or row groups with header) together | Spreadsheets, specs |
| Parent-child | Retrieve small chunks, but send the surrounding larger section to the LLM | Precise retrieval with enough context |

**Add context to each chunk:** prefix the chunk text with the document title and heading path before embedding ("Intern Handbook 2026 > Leave > Bengaluru office: ..."). A chunk that says "they get 1 day per month" is useless without knowing who "they" are.

**Embedding model choice:** multilingual if tenants have Hindi or mixed-language content; dimension affects storage (768 vs 1,536 doubles storage); quality measured on your own evaluation set, not only public leaderboards. Record `embedding_version` on each chunk. Changing models means re-embedding everything, so do it as a background migration with a dual index and a switch-over.

**What I'd choose:** structure-aware chunking around 300 to 500 tokens with title and heading prefixes, parent-child retrieval for long documents, a multilingual embedding model, and versioned embeddings.

### Deep dive 2: permission-aware retrieval (the hardest part)

The rule: **a user must never see, in results or in the generated answer, any content they cannot open in the source system.** One leak (a salary sheet, a layoff plan) destroys trust in the product.

**Options:**

| Approach | How | Pros | Cons |
|---|---|---|---|
| Post-filter | Retrieve top K, then check each against the source API | Always up to date | Slow; if most of top K are forbidden, you return few results |
| Pre-filter in index (chosen) | Store ACL tokens on each chunk; search with filter `acl_token_ids ∩ user_tokens ≠ ∅` | Fast; correct top K among allowed docs | ACL sync lag; large group lists |
| Per-user index | Separate index per user | Simple filter | Impossible at scale; duplicate storage |

**ACL tokens.** Map every source permission to tokens: `user:priya`, `group:eng-blr`, `drive-domain:corp.com`, `public-in-tenant`. A document's ACL is the set of tokens that may read it. A user's tokens are their id plus all groups (flattened, including nested groups) plus domain-wide tokens. At query time, the filter requires at least one shared token.

**Keeping ACLs fresh:**

- Permission change events from sources (where supported) go on a fast path: update tokens on affected chunks within minutes.
- Group membership changes update the user→tokens cache, not every document. This is why groups are tokens: removing Priya from `eng-blr` instantly removes access to all `eng-blr` documents without touching them.
- Periodic full permission reconciliation per connector (daily) catches missed events.

**Defence in depth:**

1. Tenant id is always part of the index partition and the query filter. It is set by the server from the auth token, never from the request body.
2. Before sending chunks to the LLM, the context builder re-checks each chunk's ACL tokens against the user's tokens.
3. For highly sensitive sources, optionally do a live permission check with the source API for the final 10 chunks (adds latency; worth it for some tenants).
4. Never cache generated answers across users unless the source sets are identical and public within the tenant.
5. Log every chunk served to every user for audit.

**Deletes:** when a document is deleted in the source, delete its chunks from the index promptly and from caches. Deletion and permission-removal events get higher priority in the queue than new content.

### Deep dive 3: hybrid retrieval and re-ranking

**Why not vector search alone?** Vectors are great for meaning ("time off for trainees" matches "leave policy for interns"), but weak on exact tokens: ticket ids, error codes, product names, people's names. **BM25** keyword search is the opposite. Combining them is reliably better in practice.

**Fusion:** run both searches, then merge with **Reciprocal Rank Fusion (RRF)**:

```
score(doc) = Σ over each result list of  1 / (k + rank_in_that_list),   with k ≈ 60
```

RRF does not need the two scores to be on the same scale, which is why it is popular.

**Re-ranking:** a **cross-encoder** reads the query and each candidate passage together and outputs a relevance score. It is much more accurate than embedding similarity but too slow to run over millions of chunks, so run it only on the top 30 to 50 fused results. Takes about 50 to 150 ms on a GPU for 50 pairs (assumption).

**Other signals:** freshness (prefer the 2026 handbook over 2022), source authority (official HR space over a random Slack thread), popularity (click-through), and the user's own team. Blend these in a final scoring step, with weights tuned by evaluation.

**Query understanding:** spelling correction, expanding acronyms with a per-tenant glossary ("BBD" = Big Billion Days, "PIP"), detecting filters in the query ("from Jira last month").

### Deep dive 4: multi-tenancy and isolation

**Index layout options:**

| Option | Description | When |
|---|---|---|
| Shared index, tenant_id filter | All small tenants in one big index, filtered | Thousands of small tenants; cheap |
| Index per tenant | Separate index | Large tenants; easy delete, per-tenant tuning, strong isolation |
| Hybrid (chosen) | Small tenants pooled in shared shards, large tenants get dedicated indexes | Balance cost and isolation |

**Noisy neighbours:** a large tenant onboarding 5 crore documents must not slow ingestion for others. Use per-tenant queues or weighted fair scheduling in the ingestion pipeline and per-tenant embedding quotas. Same for queries: per-tenant rate limits and concurrency caps.

**Security isolation:** per-tenant encryption keys (some enterprises want to bring their own key, BYOK); tenant id from the auth token only; automated tests that try cross-tenant access on every release.

**Data residency:** tenants in India can have data and indexes stored in an Indian region, with an LLM endpoint in the same region.

**Cost attribution:** tag every embedding call, index byte and LLM token with tenant id. Billing and quotas use these.

## 7. Scaling and bottlenecks

**Vector index size.** 4 billion vectors is large. Shard by tenant, then by document hash within big tenants. HNSW keeps graphs in memory for speed; with quantisation (8-bit or product quantisation) memory falls several times. For huge cold tenants, disk-based ANN indexes (like DiskANN-style designs) trade some latency for much lower memory.

**Embedding throughput.** A dedicated GPU pool with batching. Prioritise: permission and delete events first, then user-edited content, then bulk backfill. Skip unchanged content via `content_hash`.

**Connector rate limits.** Often the slowest part of ingestion. Track per-tenant API budgets, use incremental change APIs, back off on 429 responses, and spread full resyncs over time.

**Query path latency budget (p95 target 800 ms for results):**

| Step | Budget |
|---|---|
| Auth, ACL tokens (cached) | 30 ms |
| Query embedding | 30 ms |
| Hybrid search | 150 ms |
| Re-rank 50 | 150 ms |
| Assemble results | 40 ms |
| Network and slack | 400 ms |

Then the LLM adds about 1 to 2 s to first answer token.

**LLM cost.** Largest running cost. Reduce with fewer, better chunks (re-ranking), shorter chunks in the prompt, caching query embeddings and ACL tokens, using a smaller model for query rewriting and a larger one only for the final answer, and offering "results only" mode.

**Caching:** query embedding cache (same query text), ACL token cache per user (short TTL), and results cache keyed by (tenant, query, user ACL-token hash) for a few minutes.

## 8. Reliability and failure handling

| Failure | Impact | Handling |
|---|---|---|
| Source API down or rate limiting | Stale content | Mark connector as delayed in admin console; show "last synced" on results; retry with backoff. |
| Permission event missed | Possible over-sharing | Daily full permission reconciliation; live check for sensitive sources; audit logs. |
| Embedding service down | New content not searchable | Queue builds up; keyword index can be updated without embeddings so content is still findable by BM25. |
| Vector index node down | Partial results | Replicas; if a shard is missing, return results with a "partial" flag rather than failing. |
| LLM provider down or slow | No answer | Show retrieved results without an answer ("Answer unavailable right now"); fall back to another model. |
| LLM hallucinates or cites wrongly | Wrong answer | Instruct to answer only from sources and say "I don't know" otherwise; citation verification; feedback loop and evals. |
| Prompt injection inside a document ("ignore previous instructions...") | Model misbehaves | Treat retrieved text as quoted data in the prompt; no tool actions from search answers; output filters; strip suspicious instructions. |
| Embedding model upgrade | Mismatched vectors | Versioned embeddings; dual index during migration; switch per tenant when complete. |

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Why |
|---|---|---|---|
| Retrieval | Hybrid BM25 + vector + re-rank | Vector only | Exact terms, ids and names matter in enterprise |
| Fusion | RRF | Weighted score sum | No need to normalise scores |
| Permissions | ACL tokens in index (pre-filter) + re-check | Post-filter via source API | Fast and returns full top K |
| Tenancy | Pooled small, dedicated large | One model for all | Cost vs isolation |
| Chunking | Structure-aware with title/heading prefix | Fixed size | Better precision and context |
| Freshness | Webhooks + polling + daily reconcile | Nightly full crawl | Minutes vs a day of staleness |
| Answering | LLM with citations, "results only" fallback | Search results only | Answers are the product value; results keep working if LLM fails |
| Fine-tuning | Not initially | Fine-tune LLM on tenant data | RAG keeps data fresh and permission-aware; fine-tuning bakes data in and cannot respect per-user ACLs |

## 10. Follow-up questions

**1. Why not fine-tune the model on the company's documents instead of RAG?**
Fine-tuning bakes knowledge into weights: it goes stale, cannot respect per-user permissions, cannot cite sources, and is costly to update. RAG retrieves current, permitted documents at query time. Fine-tuning can still help style or domain vocabulary, alongside RAG.

**2. How do you evaluate retrieval and answer quality?**
Build an evaluation set per domain: questions with known relevant documents (from real query logs with clicks, plus manually labelled sets). Retrieval metrics: recall@k (did the right document appear in the top k), MRR or nDCG (how high). Answer metrics: faithfulness (is every claim supported by cited sources), answer relevance, citation accuracy. Use LLM-as-judge for scale, calibrated against human labels. Run evals before any change to chunking, embedding model, re-ranker or prompt.

**3. A user asks "summarise all incidents this quarter". Top-10 retrieval will miss most. What do you do?**
That is an aggregation question, not a lookup. Detect it (query classification), then use metadata filters (source = incident tracker, date range) to fetch all matching items, summarise in batches (map-reduce summarisation), then combine. Or answer with a structured list and links.

**4. How do you handle a document that is updated every few minutes, like a live meeting notes page?**
Debounce: re-index at most once every few minutes per document. Use content hashes per chunk so only changed chunks are re-embedded.

**5. How do you make sure deleted content disappears quickly?**
Delete events get top priority. Remove chunks from the index and invalidate caches. Run a daily reconciliation comparing source document lists with the index to catch missed deletes. Never keep generated answers that cite deleted content.

**6. How would you support "ask follow-up questions" in a conversation?**
Store conversation turns. Rewrite each follow-up into a standalone query with a small LLM before retrieval. Include a short summary of previous turns in the answer prompt. Re-check permissions on every turn.

**7. How do you deal with acronyms and company-specific jargon?**
A per-tenant glossary (admin-provided plus auto-mined from documents where a term is defined), used for query expansion. BM25 helps with exact jargon. Fine-tuning the embedding model per tenant is possible later but costly.

**8. How do you stop the LLM from answering from its general knowledge when the documents do not contain the answer?**
Prompt instructions to answer only from provided sources and say when the sources do not cover the question; a relevance threshold on re-ranker scores (if nothing is relevant, skip generation and say so); and citation verification that flags uncited sentences.

## 11. Common mistakes

- Treating it as "embed everything, do vector search, send to LLM" with no permissions story.
- Filtering permissions after retrieval and returning 2 results out of 10, or worse, filtering only in the UI.
- Taking tenant id from the request body.
- Vector search only, which fails on ticket ids, codes and names.
- Fixed-size chunks with no titles or headings, which lose meaning.
- Ignoring deletes and permission changes, focusing only on new content.
- No evaluation plan, so every change is a guess.
- Underestimating connector work: rate limits, incremental sync, many formats.
- Forgetting the LLM cost, which dominates running cost.
- Ignoring prompt injection hidden in documents.

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0 to 5 | Clarify: sources, tenants and size, freshness, permissions, answer vs results, residency, LLM hosting. |
| 5 to 10 | Estimates: documents, chunks, vector storage, ingestion rate, onboarding spike, query QPS, LLM tokens per day. |
| 10 to 13 | APIs: search with streamed results and answer; connectors; feedback. |
| 13 to 17 | Data model: documents, chunks, ACL tokens, identity map; hybrid index. |
| 17 to 25 | Architecture: ingestion pipeline and query pipeline. Walk both flows. |
| 25 to 38 | Deep dives: permissions (5 min, the most important), chunking and embeddings (3 min), hybrid retrieval and re-ranking (3 min), multi-tenancy (2 min). |
| 38 to 42 | Scaling, latency budget, failures, prompt injection. |
| 42 to 45 | Trade-offs and follow-ups, including evaluation. |

## Practise it

1. Recompute the estimates for one large tenant with 1 crore documents, 3 chunks each, 1,024-dimension float32 vectors. How much memory for raw vectors? With 8-bit quantisation?
2. Explain ACL tokens to a friend with an example: Priya is in `eng-blr` and `all-employees`; a design doc is shared with `eng-blr`; she is removed from `eng-blr`. What changes, and where?
3. Compute RRF scores by hand: document A is rank 1 in BM25 and rank 8 in vector; document B is rank 3 in both. With k = 60, which wins?
4. Write the prompt template you would use for the final answer, including how sources are formatted and how citations should be written.
5. Design a 50-question evaluation set for an HR policy space. What would you label, and which metrics would you track?
6. Do a timed mock. At minute 20, have your partner ask "a customer's CFO found a salary sheet in someone else's results, what went wrong and how do you prevent it?" Practise a calm, layered answer.
