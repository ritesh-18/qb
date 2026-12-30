# 061 · TF-IDF Vectorizer

**Topic:** text representation and retrieval · **Why it matters:** TF-IDF and its cousin BM25 are the keyword half of hybrid search in RAG systems. They catch exact matches (product codes, error messages, names) that embeddings often miss.

Build a TF-IDF vectorizer that produces sparse vectors, then add n-grams and document-frequency filters. Pure TypeScript, no libraries. The behaviour follows scikit-learn's `TfidfVectorizer` defaults where it makes sense. Write your code in `src/index.ts`.

```bash
npm test -- 061
npm run test:solution -- 061
```

A sparse vector stores only the non-zero entries:

```ts
interface SparseVector { indices: number[]; values: number[] } // indices strictly increasing
```

---

## L1 · Term frequencies and vocabulary

```ts
const v = new TfidfVectorizer().fit(['The cat sat', 'the dog sat']);
v.vocabulary;                     // ['cat', 'dog', 'sat', 'the']
v.transformCounts('the cat, the'); // { indices: [0, 3], values: [1, 2] }
```

- `tokenize(text)`: lowercase, then every run of letters, combining marks and digits (`/[\p{L}\p{M}\p{N}]+/gu`).
- `termFrequencies(text) → Map<term, count>`: raw counts.
- `new TfidfVectorizer(opts?)` then `fit(docs) → this`. An empty `docs` array → `RangeError`.
- `vocabulary`: every term seen in training, **sorted** (default `<` string order). A term's index is its position in this list.
- `indexOf(term)`: the index, or `-1`.
- `transformCounts(doc) → SparseVector`: raw counts of the vocabulary terms in `doc`, with indices in increasing order. Terms not in the vocabulary are ignored.
- Any method other than `fit` called before `fit` throws an `Error` containing `"fitted"`.

## L2 · Smooth IDF, L2 normalisation, cosine similarity

- `idf(term)`: `ln((1 + n) / (1 + df)) + 1`, where `n` is the number of training documents and `df` the number of documents containing the term. Unknown term → `RangeError`.
- `transform(doc) → SparseVector`: for each vocabulary term in `doc`, `tf × idf`, where `tf` is the raw count.
  - Option `sublinearTf: true` uses `1 + ln(tf)` instead of `tf`.
  - Option `norm` (default `'l2'`) divides the vector by its Euclidean length so it has length 1. `'none'` skips that. An empty vector stays empty.
- `fitTransform(docs)`: `fit`, then `transform` each document.
- `cosineSimilarity(a, b)`: dot product divided by both lengths. If either vector is all zeros, return 0. Walk the two sorted index lists together; don't build dense arrays.

## L3 · N-grams and document-frequency filters

New constructor options (invalid values → `RangeError`):

- `ngramRange: [min, max]` (default `[1, 1]`): the terms are all word n-grams for every `n` from `min` to `max`, each made by joining `n` consecutive tokens with one space. `[1, 2]` on `"new york city"` gives `new`, `york`, `city`, `new york`, `york city`. Needs integers with `1 <= min <= max`. Use the same rule in `fit` and in `transform`.
- `minDf` (default 1): keep terms whose `df >= minDf`. An integer `>= 1`.
- `maxDf` (default 1): a **fraction** in `(0, 1]`. Keep terms whose `df <= maxDf × n`. This removes words that appear almost everywhere.
- `maxFeatures` (default: no limit): after the df filters, keep only this many terms with the highest **total count across the corpus**, ties broken alphabetically. An integer `>= 1`.
- Then sort the kept terms to build the vocabulary. `idf` still uses the full number of documents `n`.
- If no terms are left, throw a `RangeError` whose message contains `"no terms"`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
