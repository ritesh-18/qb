# 012 · BM25 Keyword Search

**Topic:** retrieval, keyword search · **Why it matters:** BM25 is the keyword half of almost every hybrid RAG system. It finds exact names, error codes and product IDs that embeddings often miss.

Build a small BM25 search index in pure TypeScript. Write your code in `src/index.ts`.

```bash
npm test -- 012
npm run test:solution -- 012
```

BM25 in one paragraph: a document scores higher when it contains the query terms **often** (term frequency, with diminishing returns), when those terms are **rare** across the collection (inverse document frequency, IDF), and when the document is **short** (a match in a 5-word title means more than a match in a 5,000-word page).

---

## L1 · Tokenize and score

```ts
const idx = new BM25Index();
idx.add({ id: 'a', text: 'cat' });
idx.add({ id: 'b', text: 'dog' });
idx.search('cat');   // [{ id: 'a', score: 0.693... }]   (ln 2)
```

- `tokenize(text)`: lowercase, then split on every run of characters that are **not** a Unicode letter, combining mark or digit (`/[^\p{L}\p{M}\p{N}]+/u`). Drop empty strings. `'Hello, World! 42'` → `['hello', 'world', '42']`. Keeping marks (`\p{M}`) matters: without them, Hindi words get cut into pieces.
- `new BM25Index({ k1 = 1.2, b = 0.75 })`.
- `add({ id, text })` indexes a document. A second `add` with an existing id throws an `Error` whose message contains `"duplicate"`.
- `size` is the number of documents.
- `search(query, k = 10)` returns up to `k` hits `{ id, score }`, best first. Ties are sorted by `id` ascending. Documents with score 0 (no query term) are not returned. `k` must be a positive integer, or throw a `RangeError`.
- Each **unique** query term `t` adds to a document's score:

```
idf(t)   = ln(1 + (N - df + 0.5) / (df + 0.5))     N = number of docs, df = docs containing t
score   += idf(t) * tf * (k1 + 1) / (tf + k1 * (1 - b + b * dl / avgdl))
```

  where `tf` is how often `t` occurs in the document, `dl` is the document length in tokens, and `avgdl` is the average length over all documents.

## L2 · Field weights and phrase boost

- Documents may have a `title` as well as `text`: `add({ id, title?, text })`.
- Each field is scored **separately** with the formula above, using that field's own `df` and `avgdl` (a missing title counts as an empty field of length 0). The document score is `fieldWeights.title * titleScore + fieldWeights.text * textScore`. Defaults are `{ title: 1, text: 1 }`. A negative weight throws a `RangeError`. Skip a field whose total length over all docs is 0.
- `phraseBoost` (default `0`): for each **quoted phrase** in the query (`"new york"`), every document that already has a score and contains the phrase's tokens **consecutively** in either field gets `+ phraseBoost`. The words inside the quotes still count as normal terms too. A negative boost throws a `RangeError`.

## L3 · Incremental updates, stopwords and stemming

- `remove(id): boolean` removes a document and updates every statistic (`N`, `df`, total lengths). Returns `false` if the id is unknown. After any series of adds, removes and updates, scores must equal those of an index built from scratch with the final documents.
- `update(doc)` replaces a document, or adds it if it isn't there (upsert).
- `stopwords` option: words (case-insensitive) dropped from documents **and** queries. They don't count towards document length.
- `stem: true` applies `simpleStem` to every token after the stopword check. `simpleStem(word)` applies the **first** matching rule only:
  1. length > 4 and ends with `ies` → replace `ies` with `y` (`stories` → `story`)
  2. length > 5 and ends with `ing` → drop `ing` (`searching` → `search`)
  3. length > 4 and ends with `ed` → drop `ed` (`indexed` → `index`)
  4. length > 3, ends with `s` but not `ss` → drop `s` (`cats` → `cat`, `class` stays)
- `tokenize(text, { stopwords?: Set<string>, stem?: boolean })` applies the same rules.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
