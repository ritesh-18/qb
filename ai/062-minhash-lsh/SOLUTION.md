# 062 · Near-duplicate detection (MinHash + LSH): Solution and analysis

## Why interviewers ask this

- **Duplicates are everywhere in AI data.** Scraped web pages, support tickets, product descriptions and chunked PDFs are full of copies that differ by a word or a date. In a RAG system (retrieval-augmented generation: you fetch documents and put them in the prompt), five copies of the same paragraph fill all five retrieval slots and push out the answer. In training data, duplicates make a model memorise text. Pipelines used to build open training sets, such as the ones behind GPT-3 and The Pile, used MinHash with LSH for exactly this.
- **It tests whether you can avoid O(n²).** Comparing a million documents pair by pair is about 500 billion comparisons. The interviewer wants to see you turn that into "hash into buckets, compare only what collides".
- **It tests probabilistic thinking.** MinHash gives an estimate, and LSH gives candidates with a known chance of missing a pair. You should be able to explain the trade-off between missed duplicates and wasted comparisons.

**What's expected from a 2-year AI engineer:** get shingles and Jaccard right (L1), implement MinHash and explain why it estimates Jaccard (L2), and build banding, then reason about how `bands` and `rows` move the threshold (L3). You don't need to prove the maths. You do need to say "a slot matches with probability equal to the Jaccard similarity".

## The key idea

### 1. Turn text into a set, then compare sets
Character shingles (k-grams) make small edits cheap: changing one word only changes a few shingles. Jaccard similarity is shared shingles divided by all shingles.

### 2. MinHash: a signature whose slots match with probability J
Pick a random hash function and take the **minimum** hash over the set. For two sets A and B, the item with the smallest hash in A ∪ B is equally likely to be any item of the union. The two minimums are equal exactly when that item is in both sets. So:

```
P(min h(A) == min h(B)) = |A ∩ B| / |A ∪ B| = Jaccard(A, B)
```

Repeat with `n` different hash functions and the fraction of matching slots estimates Jaccard. The error shrinks like `1/sqrt(n)`: about ±0.06 at 256 hashes.

### 3. LSH banding: only compare what collides
Split the signature into `b` bands of `r` rows. Two documents become candidates if **any** band matches exactly.

```
signature (b=4, r=3):  [12 87 33 | 45 9 71 | 66 2 18 | 5 40 91]
                         band 0     band 1    band 2    band 3
each band → bucket key "bandIndex:values" → ids in that bucket
```

For similarity `s`, one band matches with probability `s^r`, so the chance of at least one match is `1 - (1 - s^r)^b`. That's an S-shaped curve: low for dissimilar pairs, close to 1 for similar pairs, with the steep part near `(1/b)^(1/r)`.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Shingles and Jaccard | Normalise case and whitespace; code points, not UTF-16 units; empty-set rules defined up front. |
| L2 | MinHash | Hash each string once, then derive `n` hashes by mixing with `n` seeded salts. Deterministic for a seed. |
| L3 | LSH index, threshold tuning, pipeline | Band index in the bucket key; candidates then **verify**; pick `b × r` from the target threshold. |

**Why derive hashes from one base hash?** Hashing each shingle string `n` times is the slow part. Hashing once with FNV-1a and then applying a cheap bijective mix (`fmix32(base ^ salt)`) gives `n` well-spread hashes for the cost of `n` integer operations. Production libraries such as `datasketch` use a similar trick with `(a·x + b) mod p`.

**Why verify candidates?** LSH only says "these might be similar". Some candidates share one band by luck. Check the estimated (or exact) similarity before calling them duplicates.

**Tuning:** more rows per band makes the curve steeper and shifts it right (fewer false positives, more misses). More bands shifts it left (catch more, compare more). With 100 hashes, `b=20, r=5` puts the threshold near 0.55, and `b=10, r=10` near 0.79.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The parts that matter:

```ts
signature(set: Set<string>): number[] {
  const sig = new Array<number>(this.numHashes).fill(EMPTY_SLOT);
  for (const item of set) {
    const base = fnv1a32(item);
    for (let i = 0; i < this.numHashes; i++) {
      const h = fmix32((base ^ this.salts[i]!) >>> 0);
      if (h < sig[i]!) sig[i] = h;
    }
  }
  return sig;
}

private bandKeys(signature: number[]): string[] {
  const keys: string[] = [];
  for (let b = 0; b < this.bands; b++) {
    keys.push(`${b}:${signature.slice(b * this.rows, (b + 1) * this.rows).join(',')}`);
  }
  return keys;
}
```

Note `>>> 0` everywhere: JavaScript bit operations return **signed** 32-bit numbers, and comparing signed and unsigned values gives wrong minimums.

## Complexity

Let `S` be the number of shingles in a document, `n` the number of hashes, `b` bands, and `N` documents.

- `shingles`: O(L) for text length L.
- `jaccard`: O(min(|A|, |B|)) with hash sets.
- `signature`: O(S × n) time, O(n) space.
- `add` / `candidates`: O(n) to build the band keys plus the size of the matching buckets.
- `findNearDuplicates`: O(N × S × n) to sign, plus O(candidate pairs × n) to verify. Compared with O(N² × S) for all-pairs Jaccard, this is the whole point.

## Common mistakes

1. Forgetting `>>> 0`, so hashes become negative and the minimum is wrong.
2. Leaving the band index out of the bucket key, so band 0 and band 3 with the same values collide and produce false candidates.
3. Using word shingles on very short texts. A 5-word sentence has only 3 word trigrams, and one edit changes all of them. Character shingles are steadier for short text.
4. Not normalising. "Hello World" and "hello  world" become different sets for no good reason.
5. Treating LSH candidates as confirmed duplicates without verifying the similarity.
6. Using `Math.random()` for hash salts. Signatures computed on two machines, or on two days, can't be compared.
7. Defining Jaccard of two empty sets as `0/0 = NaN` and letting the `NaN` spread.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| k-shingles after normalising | Case and whitespace rules are applied; duplicates collapse. |
| empty and short text | Edge rules from the README. |
| emoji as one character | You used code points, not UTF-16 units. |
| bad `k` | Input validation with a specific error class. |
| Jaccard values | Includes the empty-set rules. |
| signature shape, deterministic for a seed | Seeded salts; unsigned 32-bit values. |
| estimate close to true Jaccard | MinHash actually works, not just returns numbers. |
| identical sets, empty set | Normalisation flows through; `EMPTY_SLOT` contract. |
| finds near-duplicates, skips unrelated | Banding produces the right candidates; `excludeId` works. |
| band index in the key | Catches the most common banding bug. |
| threshold, probability, chooseBandsRows | You can tune the S-curve. |
| findNearDuplicates | End-to-end: each pair once, ordered, verified. |

## How to test

```bash
cd practice/ai
npm test -- 062
npx vitest 062                  # watch mode
npx vitest run 062 -t "L2"      # one level
npm run test:solution -- 062
```

## Follow-up questions to expect

- **"How would you dedupe a billion documents?"** Compute signatures in parallel (Spark or a batch job), emit `(bandKey, docId)` pairs, group by band key, and emit candidate pairs from each bucket. Then verify and use union-find to group duplicates into clusters and keep one per cluster.
- **"MinHash or embeddings for duplicates?"** MinHash finds **textual** near-copies cheaply and predictably. Embeddings find **paraphrases**, but cost more and need a tuned cosine threshold. Many pipelines run MinHash first, then optionally embeddings for semantic duplicates.
- **"What about huge buckets?"** Boilerplate such as cookie banners makes everyone collide. Strip boilerplate before shingling, cap bucket size, or drop very common shingles.
- **"How do you choose `k`?"** Big enough that random documents share few shingles: around 5 characters for short text, 9 or more for long documents, or word 3-grams to 5-grams for long documents.
- **"How would you handle a stream of new documents?"** Keep the LSH index in a key-value store (Redis or a database table keyed by band key). For each new document, query candidates, verify, then insert.
