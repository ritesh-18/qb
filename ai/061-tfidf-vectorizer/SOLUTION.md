# 061 · TF-IDF Vectorizer: Solution and analysis

## Why interviewers ask this

- **Hybrid search is standard in RAG.** Many production retrieval systems combine dense embeddings with a keyword score (TF-IDF or BM25), because embeddings are weak at exact strings: error codes like `ERR_SSL_PROTOCOL_ERROR`, SKUs, people's names, or rare technical terms. Elasticsearch, OpenSearch and most vector databases offer this combination.
- **It's a clean data-structure exercise.** Vocabulary building, sparse vectors, a merge-walk dot product and filtering rules are all things you'd write in an LLD round.
- **It tests whether you know why the formula has each part.** Why the log? Why smooth? Why normalise? Why drop words that are in 90% of documents?

**What's expected from a 2-year AI engineer:** correct counting and a stable vocabulary (L1), the exact smooth-IDF formula, normalisation and a sparse cosine (L2), and n-grams with df filtering (L3). You should also know how BM25 improves on TF-IDF and when to use keyword search alongside embeddings.

## The key idea

A word is a good signal for a document when it's **frequent in that document** (TF) and **rare in the collection** (IDF).

```
corpus: "the cat sat" | "the dog sat" | "the cat ran"      n = 3

term   df   idf = ln((1+n)/(1+df)) + 1
the     3   ln(4/4) + 1 = 1.00      ← in every document: weak signal
cat     2   ln(4/3) + 1 = 1.29
dog     1   ln(4/2) + 1 = 1.69      ← rare: strong signal
```

- **The `+1` inside** (smoothing) acts as if one extra document contained every term. A term with `df = 0` (for example, one added to a fixed vocabulary but missing from the training documents) would otherwise divide by zero.
- **The `+1` outside** keeps terms that appear in every document from getting weight exactly 0.
- **L2 normalisation** makes long and short documents comparable. Without it, a long document matches everything just because it has more words.

**Sparse vectors.** A vocabulary can have 100k terms and a document only 50 of them. Storing `(index, value)` pairs sorted by index makes the dot product a merge of two sorted lists:

```
a: (0, .5) (4, .3) (9, .8)
b: (4, .6) (7, .1) (9, .2)
        └ match ┘          └ match ┘    dot = .3·.6 + .8·.2
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Tokens, counts, vocabulary | Unicode-aware tokens; sorted vocabulary for stable indices; ignore unknown terms. |
| L2 | Smooth idf, tf-idf, l2 norm, cosine | scikit-learn's formula; normalise after weighting; merge-walk cosine. |
| L3 | n-grams, minDf, maxDf, maxFeatures | Same term extraction for fit and transform; filter by df, then cap by corpus frequency; idf uses the full n. |

**Why a sorted vocabulary.** Insertion order depends on the order of documents. Sorting makes the index of each term the same no matter how the corpus is shuffled, which matters when you store vectors and reload the vectorizer later.

**Why n-grams.** "new york" means something that neither "new" nor "york" does. Bigrams capture short phrases and negations ("not good"). The cost is a much larger vocabulary, which is why n-grams and df filters usually go together.

**`minDf` and `maxDf`.** Terms in only one document are often typos or IDs and mostly add noise and memory. Terms in nearly every document are stop words for *this* corpus (for a support-ticket dataset, maybe "ticket" and "help"). `maxDf` removes them without a hand-written stop list.

**The int vs float trap.** In scikit-learn, `max_df=1.0` means "100% of documents" but `max_df=1` means "at most one document". In JavaScript `1` and `1.0` are the same number, so this API keeps `minDf` as a count and `maxDf` as a fraction. Mentioning this shows you've used the real library carefully.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). Fitting with filters:

```ts
let kept = [...df.keys()].filter((t) => df.get(t)! >= minDf && df.get(t)! <= maxDf * n);
if (kept.length > maxFeatures) {
  kept = kept.sort((a, b) => total.get(b)! - total.get(a)! || byString(a, b)).slice(0, maxFeatures);
}
if (kept.length === 0) throw new RangeError('after filtering, no terms remain');
this.vocab = kept.sort(byString);
this.idfs = this.vocab.map((t) => Math.log((1 + n) / (1 + df.get(t)!)) + 1);
```

Transform:

```ts
const { indices, values } = this.transformCounts(doc);
const out = values.map((tf, k) => (sublinearTf ? 1 + Math.log(tf) : tf) * this.idfs[indices[k]]);
if (norm === 'l2') {
  const len = Math.hypot(...out);
  if (len > 0) for (let k = 0; k < out.length; k++) out[k] /= len;
}
```

Sparse cosine:

```ts
while (i < a.indices.length && j < b.indices.length) {
  if (a.indices[i] === b.indices[j]) dot += a.values[i++] * b.values[j++];
  else if (a.indices[i] < b.indices[j]) i++;
  else j++;
}
```

## Complexity

With T total terms in the corpus (after n-gram expansion), V vocabulary size and a document with t terms:

- `fit`: O(T) to count, plus O(V log V) to sort the vocabulary.
- `transformCounts`, `transform`: O(t log t) (counting is O(t); sorting the indices is O(t log t)).
- `cosineSimilarity`: O(|a| + |b|), the number of non-zero entries.
- Space: O(V) for the vocabulary and idf array; each vector is O(t).

N-grams multiply T by roughly the number of n values in the range, which is why the filters matter.

## Common mistakes

1. Forgetting to normalise, so long documents score high against every query.
2. Using `ln(n / df)` without smoothing: terms in every document get weight 0, and you'll divide by zero if df can be 0.
3. Building the vocabulary in insertion order, so indices change when documents are reordered.
4. Using a different tokenizer or n-gram range in `transform` than in `fit`.
5. Converting sparse vectors to dense arrays to compute cosine, which is slow and memory-heavy for large vocabularies.
6. Computing idf with the number of documents *after* filtering, or only counting docs that still have kept terms.
7. Treating `maxDf` as a count in one place and a fraction in another.
8. Tokenising with `\w`, which breaks Hindi, accented words and other non-ASCII text.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| tokenize, including Hindi | Unicode letters and marks. |
| termFrequencies | Raw counts. |
| sorted vocabulary, indexOf | Stable indices. |
| transformCounts | Sorted sparse output; unknown terms ignored. |
| empty corpus, before fit | Validation. |
| idf values | The exact smooth formula. |
| norm none | Raw tf × idf. |
| unit length, empty | L2 normalisation and its edge case. |
| sublinear tf | `1 + ln(tf)`. |
| cosine ranking, zero vectors | Rare terms matter; zero vectors return 0. |
| bigrams | Joining rule and sorted vocabulary with spaces. |
| bigrams only | Range handling and short documents. |
| minDf and maxDf | Both filters and their combination. |
| maxFeatures | Corpus-frequency cap with deterministic ties. |
| idf after filtering | Uses the full n; removed terms are gone. |
| invalid options, nothing left | Clear errors. |

## How to test

```bash
cd practice/ai
npm test -- 061
npx vitest 061                  # watch mode
npx vitest run 061 -t "L2"      # one level
npm run test:solution -- 061
```

## Follow-up questions to expect

- **"How is BM25 different from TF-IDF?"** BM25 saturates term frequency (the tenth occurrence adds much less than the second, controlled by `k1`) and normalises by document length relative to the average (controlled by `b`) instead of by vector length. It's the default ranking in Lucene, Elasticsearch and OpenSearch.
- **"How do you combine TF-IDF or BM25 with embeddings in a RAG system?"** Run both searches, then merge the ranked lists, commonly with Reciprocal Rank Fusion (sum of `1 / (k + rank)` per document), which avoids having to calibrate two different score scales. Optionally rerank the merged top results with a cross-encoder.
- **"How would you search 10 million documents with this?"** Build an inverted index: for each term, a list of (document, weight) pairs. A query only touches the lists of its own terms, so you never compare against every document.
- **"Your vocabulary keeps growing in production. What do you do?"** Fix the vocabulary at fit time and refit on a schedule, or use the hashing trick (map each term to `hash(term) mod D`), which needs no vocabulary at all at the cost of occasional collisions.
- **"When would TF-IDF beat embeddings?"** Exact identifiers, rare jargon, new product names the embedding model never saw, and languages or domains the embedding model handles poorly. It's also fully explainable: you can show exactly which words matched.
