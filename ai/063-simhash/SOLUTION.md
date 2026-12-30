# 063 · SimHash dedupe: Solution and analysis

## Why interviewers ask this

- **It's a real production technique.** Google described using SimHash with 64-bit fingerprints to detect near-duplicate web pages during crawling (Manku, Jain and Das Sarma, WWW 2007). Data teams use the same idea to clean scraped text before embedding it or training on it.
- **It tests bit-level comfort in JavaScript.** Normal numbers only hold 53 bits exactly, so a 64-bit fingerprint needs `bigint`. Many candidates hit this the hard way.
- **It tests the leap from "compare all pairs" to "index cleverly".** The pigeonhole block index is a neat, explainable trick, and the interviewer wants to hear you derive it.

**What's expected from a 2-year AI engineer:** a correct simhash with weights (L1), Hamming distance with `bigint` and validation (L2), and an index that avoids a full scan, with the reasoning for why it never misses a match (L3). You should also be able to say when SimHash is the wrong tool (paraphrases, very short texts).

## The key idea

### 1. Similar inputs, similar fingerprints
A normal hash changes completely when one character changes. SimHash is built so that small changes to the input flip only a few bits. Each token votes on every bit:

```
token     hash bits (last 4)   weight   votes for bits 3..0
"refund"  1 0 1 1              2        +2 -2 +2 +2
"policy"  0 0 1 0              1        -1 -1 +1 -1
"days"    1 1 0 0              1        +1 +1 -1 -1
totals                                  +2 -2 +2  0
result bits (total > 0)                  1  0  1  0
```

Changing one word changes the votes of one or two tokens. Most totals keep their sign, so most bits stay the same.

### 2. Distance is popcount of XOR
`a ^ b` has a 1 wherever the fingerprints differ. Count the ones. `x &= x - 1n` clears the lowest set bit, so the loop runs once per differing bit.

### 3. Pigeonhole index
If `distance <= k` and the 64 bits are cut into `k + 1` blocks, the `k` differing bits can touch at most `k` blocks, so one block is identical. Store one hash table per block. To query, look up each block's value, gather the ids, and verify them with the exact distance. This finds **every** match, with no misses, and checks only a few candidates when the data is spread out.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | FNV-1a 64 and simhash | `bigint` for 64 bits; UTF-8 bytes; token counts as weights; `> 0` sets a bit. |
| L2 | Hamming distance, threshold | Validate the unsigned 64-bit range; inclusive threshold. |
| L3 | Block index | `k + 1` blocks or more; one table per block; verify candidates exactly. |

**Choosing blocks:** more blocks means narrower blocks, so each table key is less selective and you check more candidates. Exactly `k + 1` blocks gives the widest blocks. The Google paper goes further and stores several **permuted** copies of the fingerprints so that each lookup uses a wider key. That trades memory for fewer candidates.

**Tokens and weights:** we use word counts. Real systems often use word shingles (pairs or triples of words) and TF-IDF weights so that rare words count more than "the".

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core:

```ts
export function simhash(text: string): bigint {
  const counts = new Map<string, number>();
  for (const t of tokenize(text)) counts.set(t, (counts.get(t) ?? 0) + 1);
  if (counts.size === 0) return 0n;
  const v = new Array<number>(64).fill(0);
  for (const [token, weight] of counts) {
    const h = fnv1a64(token);
    for (let i = 0; i < 64; i++) v[i]! += (h >> BigInt(i)) & 1n ? weight : -weight;
  }
  let out = 0n;
  for (let i = 0; i < 64; i++) if (v[i]! > 0) out |= 1n << BigInt(i);
  return out;
}

query(hash: bigint): Match[] {
  const candidates = new Set<string>();
  this.blockValues(hash).forEach((value, i) => {
    for (const id of this.tables[i]!.get(value) ?? []) candidates.add(id);
  });
  // ...verify each candidate with hammingDistance, keep <= maxDistance, sort
}
```

## Complexity

Let `T` be the number of tokens and `B` the number of blocks.

- `fnv1a64`: O(bytes).
- `simhash`: O(T × 64).
- `hammingDistance`: O(number of differing bits), at most 64.
- `add`: O(B).
- `query`: O(B + C), where C is the number of candidates. In the worst case (many identical blocks), C approaches N, so this is a speed-up for typical data, not a guarantee.
- Memory: O(N × B) ids across the tables.

## Common mistakes

1. Storing the fingerprint in a `number`. Bits above 53 are silently lost.
2. Mixing `number` and `bigint` (`h >> i` with a number `i`), which throws a `TypeError`.
3. Hashing UTF-16 code units instead of UTF-8 bytes, so your values don't match any other FNV implementation.
4. Ignoring weights, so a document that repeats one word looks like any other document with that word.
5. Using `>= 0` instead of `> 0`, which flips ties and makes empty text non-zero.
6. Building only `k` blocks. With `k` blocks the pigeonhole argument fails, and matches whose differing bits hit every block are missed.
7. Returning candidates without verifying the exact distance.
8. Tokenising Hindi with `\p{L}` only, which drops the vowel signs and splits words apart.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| fnv1a64 reference values | Your hash matches the standard, byte by byte. |
| tokenize with Hindi | Combining marks are part of words. |
| single token, empty text | The vote logic and the `0n` rule. |
| order and case independence | It's a bag of words, normalised. |
| weights | A repeated token outvotes a single one. |
| Hamming basics and range checks | `bigint` popcount and validation. |
| one-word edit vs unrelated text | SimHash keeps similar text close. |
| index sorted results | Distance, then id ordering. |
| bits spread across blocks | Pigeonhole guarantee holds; no misses. |
| fewer candidates than size | The index really avoids a scan. |
| config validation, uneven widths | `blocks > maxDistance`, any block count up to 64. |
| end to end | Text in, near-duplicate id out. |

## How to test

```bash
cd practice/ai
npm test -- 063
npx vitest 063                  # watch mode
npx vitest run 063 -t "L2"      # one level
npm run test:solution -- 063
```

## Follow-up questions to expect

- **"SimHash or MinHash?"** SimHash stores 8 bytes per document and compares with one XOR, which is great for billions of pages. MinHash estimates Jaccard more directly and its LSH threshold is easier to tune. Both find textual near-copies, not paraphrases.
- **"Why does it fail on short texts?"** With few tokens, each token's vote is large, so changing one word flips many bits. Use a lower threshold, character shingles, or exact matching for short strings.
- **"How do you scale the index?"** Store `(blockIndex, blockValue) → ids` in a key-value store, sharded by key. Or sort permuted fingerprint tables and binary search, as in the Google paper.
- **"How would you pick the threshold?"** Label a few hundred pairs at different distances, plot precision and recall, and pick the distance where false merges become rare. Three bits out of 64 is a common starting point for web pages.
- **"What about embeddings?"** Use embeddings for semantic duplicates (same meaning, different words). They cost more, so run SimHash first to drop cheap exact and near copies.
