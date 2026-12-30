# 012 · BM25 Keyword Search: Solution and analysis

## Why interviewers ask this

- **Vector search alone is not enough.** Embeddings are good at meaning and bad at exact strings: an error code like `ERR_SSL_PROTOCOL`, a SKU, a person's name, a new product word the embedding model never saw. Production RAG systems (Elasticsearch, OpenSearch, Vespa, Weaviate, Pinecone's hybrid mode, Azure AI Search) pair a vector index with BM25. If you can only call `vectorStore.query()`, you can't debug half of your retrieval.
- **It tests whether you know what an inverted index is.** "Term → set of documents" is the data structure behind every search engine. Interviewers want to see you build it, keep its statistics right, and avoid scanning every document per query.
- **It's a clean LLD problem with real trade-offs:** tokenization choices, field weighting, phrase matching, and keeping statistics correct under deletes.

**What they expect from a 2-year AI engineer:** write the formula from memory or derive it (L1), explain why title matches should count more and how phrase matching works (L2), and keep the index correct as documents change (L3). You should also say when you'd reach for Elasticsearch or Postgres full-text search instead of writing your own.

## The key idea

Three forces, multiplied together for each query term:

```
          rare term?                 seen often?          short doc?
score += idf(t)        *   tf * (k1+1) / (tf + k1 * (1 - b + b * dl/avgdl))
         ln(1 + (N-df+0.5)/(df+0.5))
```

- **IDF** rewards rare terms. "the" appears everywhere, so it gets almost no weight. "pgvector" appears in 2 of 10,000 docs, so it gets a lot.
- **Term frequency saturates.** With `k1 = 1.2`, the tf part goes 1 → 1.38 → 1.57 ... and never passes `k1 + 1 = 2.2`. A page that says "cat" 50 times is not 50 times more about cats. This is what separates BM25 from plain TF-IDF.
- **Length normalisation** (`b = 0.75`) divides by how long this document is compared with the average. A match in a short document means more.

The inverted index makes search touch only documents that contain at least one query term:

```
postings["cat"] = { a, c }        search("cat dog") -> candidates = {a, c} ∪ postings["dog"]
postings["dog"] = { b }
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Tokenize, add, search | Inverted index (`term → Set<docId>`) plus per-doc term counts; df is the size of the posting set. |
| L2 | Title vs body, phrase boost | Score each field with its own `df` and `avgdl`, then take a weighted sum. Keep token sequences so phrases can be checked. |
| L3 | Remove/update, stopwords, stemming | Every statistic is a sum, so removing a doc subtracts exactly what `add` added. Normalise text the same way for docs and queries. |

**Why score fields separately?** Titles are short and dense. If you mix title and body into one bag of words, a title match is diluted by a long body. Separate stats keep "pricing in a 1-word title" strong. Real engines go further with BM25F (combine field frequencies before saturation), which is a good thing to mention.

**Why is the phrase boost additive and only for docs that already scored?** A phrase match means all its words matched, so the doc is already a candidate. Adding a constant is simple to reason about: the test checks that `b`'s score rises by exactly the boost and `a`'s doesn't change. A multiplier would make the boost depend on the base score, which is harder to tune.

**Why must stopwords and stemming apply to both sides?** If you stem documents but not queries, "searching" is stored as "search" and the query "searching" never matches. Tokenization is part of the index's contract. Changing it means re-indexing everything.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The scoring loop:

```ts
for (const f of FIELDS) {
  const w = this.weights[f];
  const { postings, totalLen } = this.stats[f];
  if (w === 0 || totalLen === 0) continue;
  const avgdl = totalLen / N;
  for (const term of terms) {                        // unique query terms
    const ids = postings.get(term);
    if (!ids) continue;
    const idf = Math.log(1 + (N - ids.size + 0.5) / (ids.size + 0.5));
    for (const id of ids) {                          // only docs containing the term
      const d = this.docs.get(id)!;
      const tf = d.tf[f].get(term)!;
      const norm = tf + this.k1 * (1 - this.b + (this.b * d.tokens[f].length) / avgdl);
      scores.set(id, (scores.get(id) ?? 0) + w * idf * ((tf * (this.k1 + 1)) / norm));
    }
  }
}
```

Removal is the mirror of `add`:

```ts
for (const f of FIELDS) {
  s.totalLen -= stored.tokens[f].length;
  for (const term of stored.tf[f].keys()) {
    const set = s.postings.get(term)!;
    set.delete(id);
    if (set.size === 0) s.postings.delete(term);
  }
}
```

The `ln(1 + ...)` form of IDF is the one Lucene uses. The classic Robertson form `ln((N - df + 0.5)/(df + 0.5))` goes **negative** for terms in more than half the documents, which makes matching a common word *lower* a score. The `1 +` keeps IDF positive.

## Complexity

Let `q` be the number of unique query terms and `P` the total size of their posting lists.

- **add / remove:** O(L) where L is the document's token count.
- **search:** O(P) to score, plus O(C log C) to sort the C candidates. Phrase checks add O(C × L) in this simple version.
- **space:** O(total tokens) for stored tokens and term counts, plus the postings.

Real engines store postings as sorted, compressed integer arrays and use algorithms like WAND or block-max WAND to skip documents that can't reach the top k.

## Common mistakes

1. Using the Robertson IDF without the `1 +`, so very common terms get negative scores.
2. Counting a repeated query term twice (`"cat cat"`). Our spec uses unique terms. Lucene does count repeats, so say which you chose.
3. Forgetting to update `df` and `avgdl` on remove, so scores drift after edits. The "same as rebuild" test catches this.
4. Splitting on `\W` or `[^a-z0-9]`, which deletes every non-English word. Even `\p{L}` alone breaks Hindi, because vowel signs are combining marks (`\p{M}`).
5. Stemming documents but not queries, or applying stopwords after stemming (so "the" survives as a stem of something).
6. Scanning every document on every query instead of using postings.
7. Mixing title and body into one field, so short title matches are drowned by long bodies.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| tokenize, including Hindi | Unicode-safe splitting with combining marks. |
| exact score = ln 2 | The formula and IDF variant are right. |
| rare term counts more | IDF works. |
| shorter docs win | Length normalisation works. |
| tf saturates | You used BM25's saturation, not raw tf. |
| empty query, no match, k, ties | Edge cases and deterministic order. |
| duplicate id, bad k | Input validation with specific errors. |
| title weight 3 vs 0.5 | Fields are scored separately and weighted. |
| phrase boost adds exactly the boost | Phrase detection is consecutive and additive. |
| phrase in title | Phrases are checked in both fields. |
| remove → score equals fresh index | Statistics are kept exactly. |
| update / upsert | Replace semantics. |
| incremental == rebuild | The strongest correctness check for a mutable index. |
| stopwords, simpleStem, stem matching | Text normalisation applies to docs and queries. |

## How to test

```bash
cd practice/ai
npm test -- 012
npx vitest 012                  # watch mode
npx vitest run 012 -t "L2"      # one level
npm run test:solution -- 012
```

## Follow-up questions to expect

- **"When does BM25 beat embeddings, and the other way round?"** BM25 wins on exact tokens: IDs, names, code, rare jargon, and new words. Embeddings win on paraphrases and synonyms ("cheap" vs "low cost"). That's why hybrid search with fusion (question 013) is the common default.
- **"How would you scale this to 100 million documents?"** Shard the index by document, run the query on every shard, and merge the top-k lists. Note that each shard has its own df, so IDF differs slightly between shards. Elasticsearch accepts this by default and offers a global-statistics mode (`dfs_query_then_fetch`) when it matters.
- **"How do you handle deletes in a real engine?"** Lucene doesn't rewrite postings on delete. It marks the doc as deleted in a bitmap and cleans up when segments merge. Statistics can be slightly stale until then.
- **"Would you build this yourself in production?"** Usually not. Postgres full-text search, Elasticsearch/OpenSearch, or the hybrid mode of your vector database are better choices. Building it shows you can tune `k1`, `b`, field boosts and analyzers when results look wrong.
- **"How do you choose k1 and b?"** Start with the defaults (1.2 and 0.75), then tune on a labelled evaluation set using recall@k or nDCG. Collections of short texts (titles, tweets) often want a lower `b`.
- **"What about languages without spaces, like Chinese or Japanese?"** Splitting on non-letters fails. You need a language-specific segmenter or character n-grams.
