# 032 · Inverted index search engine

**Topic:** search, data structures, query parsing · **Asked at:** Google, Amazon, Atlassian, Flipkart (product search), Swiggy

Build a small full-text search engine: index documents, answer boolean queries and phrase queries, then rank results with TF-IDF. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 032                  # your code
npm run test:solution -- 032     # the reference solution
```

---

## L1 · Index documents, AND query

```ts
const idx = new SearchIndex();
idx.add('d1', 'The quick brown fox');
idx.add('d2', 'the lazy dog');
idx.add('d3', 'Quick dog, quick fox');
idx.search('quick');      // ['d1', 'd3']
idx.search('quick dog');  // ['d3']   (every word must appear)
```

- `tokenize(text): string[]` lowercases the text and returns every run of `[a-z0-9]` characters. `'Hello, World-2!'` gives `['hello', 'world', '2']`. Use it for documents and queries.
- `add(id, text)` indexes a document. Adding an id that already exists **replaces** the old document, and the id moves to the end of the insertion order.
- `remove(id)` returns `true` if a document was removed.
- `size` is the number of documents.
- `search(query)` returns the ids of documents that contain **every** word of the query, in insertion order. An empty query, or a query with no words, returns `[]`.
- Don't scan every document for every query. Keep an **inverted index**: term → documents that contain it.

## L2 · OR, NOT and phrase search

`search` now understands a small query language:

- Words next to each other are ANDed.
- The exact word `OR` (uppercase) splits the query into groups. A document matches if it matches **any** group. So `quick dog OR lazy` means `(quick AND dog) OR lazy`.
- `NOT word` or `-word` excludes documents that contain the word.
- `"quoted words"` is a **phrase**: the words must appear next to each other, in that order. Phrases can be negated too: `-"quick brown"` or `NOT "quick brown"`.
- A group with only negative clauses means "all documents except these". `-quick` returns every document without `quick`.
- A phrase with one word is just that word.

To support phrases, store the **positions** of every term in every document (the first token is position 0).

## L3 · TF-IDF ranking and pagination

`rank(query, { page?, pageSize? })` returns:

```ts
{ results: { id, score }[], total, page, pageSize, totalPages }
```

- The matching documents are exactly those `search(query)` returns.
- `score` is the sum, over each **distinct** word in the query's positive clauses (phrase words included, negated words not), of `tf × idf`, where
  - `tf = (times the word appears in the doc) / (number of tokens in the doc)`
  - `idf = ln(1 + N / df)`, with `N` = number of documents and `df` = number of documents that contain the word.
  - Words that don't appear in the document add nothing.
- Sort by score, highest first. Equal scores keep insertion order.
- `page` is 1-based and defaults to 1. `pageSize` defaults to 10. Both must be integers ≥ 1, or throw a `RangeError`. A page past the end returns empty `results`. `totalPages = ceil(total / pageSize)`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
