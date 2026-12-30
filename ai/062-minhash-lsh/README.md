# 062 · Near-duplicate detection (MinHash + LSH)

**Topic:** deduplication · **Why it matters:** duplicate documents waste embedding cost, crowd out useful chunks in RAG results, and make models memorise training data.

Build near-duplicate detection in pure TypeScript: shingles and Jaccard similarity, then MinHash signatures, then an LSH (locality-sensitive hashing) index that finds candidate pairs without comparing every document with every other one. Write your code in `src/index.ts`.

```bash
npm test -- 062
npm run test:solution -- 062
```

---

## L1 · Shingles and Jaccard

```ts
shingles('Hello', 3);                  // Set { 'hel', 'ell', 'llo' }
jaccard(new Set(['x', 'y', 'z']), new Set(['y', 'z', 'w'])); // 0.5  (2 shared / 4 total)
```

- `shingles(text: string, k = 3): Set<string>` returns all character k-grams (runs of `k` consecutive characters).
  - Normalise first: lowercase, replace every run of whitespace with one space, and trim.
  - Count characters as **code points** (`Array.from`), so an emoji is one character.
  - Empty text (after normalising) gives an empty set. Text shorter than `k` gives a set with the whole normalised text.
  - `k` must be a positive integer, or throw a `RangeError`.
- `jaccard(a, b): number` is `|a ∩ b| / |a ∪ b|`. Two empty sets give `1`. One empty set and one non-empty set give `0`.

## L2 · MinHash signatures

- `new MinHasher(numHashes: number, seed = 1)`. `numHashes` must be a positive integer, or throw a `RangeError`.
- `signature(set: Set<string>): number[]` returns `numHashes` unsigned 32-bit integers. Slot `i` is the minimum of hash function `i` over all items in the set.
  - Build the `numHashes` hash functions deterministically from `seed` (for example a seeded RNG that produces one salt per function). The same seed must give the same signature; a different seed should give a different one.
  - The signature of an empty set is every slot set to the exported constant `EMPTY_SLOT` (`0xffffffff`).
- `MinHasher.estimate(a: number[], b: number[]): number` is the fraction of slots where the two signatures are equal. This estimates the Jaccard similarity. Throw a `RangeError` if the lengths differ or are zero.
- With 256 hashes, the estimate should be within 0.1 of the true Jaccard for ordinary sentences.

## L3 · LSH banding and threshold tuning

- `new LSHIndex({ bands, rows })`. Both must be positive integers, or throw a `RangeError`. Signatures must have exactly `bands * rows` slots, or `add` and `candidates` throw a `RangeError`.
- `add(id: string, signature: number[])` splits the signature into `bands` bands of `rows` slots each and puts the id in one bucket per band. The **band index is part of the bucket key**, so identical values in different bands don't collide. Adding an existing id throws an `Error` whose message contains `"duplicate"`.
- `candidates(signature, excludeId?): string[]` returns every id that shares at least one bucket with the signature, without duplicates, sorted, and without `excludeId`.
- `size` is the number of ids added.
- `LSHIndex.threshold(bands, rows)` returns `(1/bands)^(1/rows)`, the similarity where the S-curve is steepest.
- `LSHIndex.probability(s, bands, rows)` returns `1 - (1 - s^rows)^bands`, the chance that two documents with similarity `s` become candidates.
- `LSHIndex.chooseBandsRows(numHashes, target)` tries every `rows` that divides `numHashes` exactly and returns the `{ bands, rows }` whose threshold is closest to `target`. On a tie, pick the smaller `rows`. `target` must be strictly between 0 and 1, or throw a `RangeError`.
- `findNearDuplicates(docs: Record<string, string>, { numHashes, bands, rows, minSimilarity, k?, seed? })` shingles and signs every document, indexes them, then for each candidate pair checks the **estimated** similarity. It returns `[idA, idB, similarity]` triples with `idA < idB`, each pair once, sorted by `idA` then `idB`, keeping only pairs with similarity `>= minSimilarity`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
