# 096 · Word Vectors from Co-occurrence

**Topic:** embeddings from first principles · **Why it matters:** every embedding API you call rests on one idea: words that appear in similar contexts mean similar things. Building count-based vectors yourself shows what an embedding is, why cosine similarity works, and where `king − man + woman ≈ queen` comes from.

Build word vectors with no libraries: count neighbours, reweight the counts with PPMI, and compress them with a small SVD done by power iteration. Write your code in `src/index.ts`.

```bash
npm test -- 096
npm run test:solution -- 096
```

---

## L1 · Co-occurrence matrix with a window

```ts
const m = CooccurrenceModel.fromText('the cat drinks milk . the dog drinks milk', { window: 2 });
m.vocab;                    // ['drinks', 'milk', 'the', 'cat', 'dog']
m.count('drinks', 'milk');  // 2
```

- `tokenize(text)`: lowercase, then take every run of Unicode letters (and combining marks) or every run of digits. Everything else separates words. `'The Cat, 42!'` → `['the', 'cat', '42']`.
- `CooccurrenceModel.fromText(text, { window, minCount = 1 })`:
  - Count word frequencies. The vocab is every word with count `>= minCount`, sorted by **count descending, then alphabetically**. Word `vocab[i]` has index `i`.
  - **Remove words below `minCount` from the token stream first**, then count windows on what's left.
  - For every pair of positions `i < j` with `j − i <= window`, add 1 to cell `[w_i][w_j]` **and** 1 to `[w_j][w_i]`. So the matrix is symmetric, and a word next to itself adds 2 to its diagonal cell.
  - `window` must be a positive integer, otherwise throw a `RangeError`.
- `indexOf(word)` returns the index or `-1`. `count(a, b)` returns the cell, or `0` if either word is unknown. `matrix()` returns a **copy**.

## L2 · PPMI weighting

Raw counts are dominated by frequent words like "the". **Pointwise mutual information** asks: do these two words appear together more often than chance would predict?

`ppmi({ alpha = 1 })` returns a new matrix where, with `total` = the sum of all cells, `row_i` = the sum of row `i`, and `col_j` = the sum of column `j`:

```
P(w, c) = C[w][c] / total
P(w)    = row_w / total
Pα(c)   = col_c^α / Σ_k col_k^α
PPMI    = max(0, ln( P(w, c) / (P(w) · Pα(c)) ))     and 0 when C[w][c] = 0
```

Use the natural log. `alpha = 0.75` is the "context distribution smoothing" trick from word2vec.

## L3 · SVD-lite by power iteration, similarity and analogies

- `createRng(seed)`: a seeded random number generator returning floats in `[0, 1)` (mulberry32 is a good choice).
- `topSingular(matrix, k, { iterations = 100, seed = 1 })` returns `{ values, U, V }`: the top `k` singular values (largest first), with `U[d]` and `V[d]` the matching left and right singular vectors (unit length). Method:
  1. Start `v` from the seeded random generator.
  2. Repeat `iterations` times: `v ← normalize(Mᵀ(M v))`.
  3. `σ = |M v|`, `u = M v / σ`. Flip the signs of `u` and `v` together so the entry of `v` with the largest absolute value is positive.
  4. **Deflate:** `M ← M − σ u vᵀ`, then find the next component.
  - Stop early (return fewer components) when `σ < 1e-9`, or when `k` exceeds the number of rows or columns. `k < 1` → `RangeError`.
- `embed(dim, { iterations, seed, alpha })` runs `topSingular` on `ppmi({ alpha })`. The vector for word `i` is `[U[0][i]·√σ0, U[1][i]·√σ1, ...]`.
- `vector(word)` returns a copy of its vector. Throw an `Error` mentioning `embed` if `embed()` hasn't been called, and a `RangeError` for an unknown word. `vectorsMap()` returns all vectors.
- `cosine(a, b)`: cosine similarity; `0` if either vector is all zeros; `RangeError` if lengths differ.
- `similarity(a, b)` is the cosine of their vectors. `mostSimilar(word, k)` returns the top `k` other words as `{ word, score }`, best first.
- `analogy(vectors, a, b, c, k = 1)`: "a is to b as c is to ?". Return the `k` words closest by cosine to `b − a + c`, **excluding** `a`, `b` and `c`. Unknown word → `RangeError`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
