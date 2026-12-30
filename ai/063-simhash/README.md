# 063 · SimHash dedupe

**Topic:** deduplication · **Why it matters:** a 64-bit fingerprint per document lets you spot near-copies in a huge corpus with one integer comparison, which is how web crawlers and data pipelines drop duplicate pages before they reach an index or a training run.

Build SimHash with `bigint`, Hamming distance, and an index that finds near-duplicates without scanning every stored hash. Write your code in `src/index.ts`.

```bash
npm test -- 063
npm run test:solution -- 063
```

---

## L1 · 64-bit simhash of text

```ts
fnv1a64('a');                      // 0xaf63dc4c8601ec8cn
simhash('refund');                 // same as fnv1a64('refund')
simhash('alpha beta') === simhash('BETA alpha'); // true
```

- `fnv1a64(s: string): bigint` is the 64-bit FNV-1a hash over the **UTF-8 bytes** of `s`: start at `0xcbf29ce484222325n`; for each byte, XOR it in, then multiply by `0x100000001b3n` and keep the low 64 bits.
- `tokenize(text): string[]` lowercases and returns the runs of letters, combining marks and digits (`/[\p{L}\p{M}\p{N}]+/gu`). The marks matter: Hindi vowel signs are combining marks, and without them `नमस्ते` breaks into pieces.
- `simhash(text): bigint`:
  1. Count each token. The count is its weight.
  2. Keep 64 running totals. For each distinct token with hash `h` and weight `w`, for each bit `i` (0 = least significant), add `w` if bit `i` of `h` is 1, otherwise subtract `w`.
  3. Bit `i` of the result is 1 when total `i` is **strictly greater than 0**.
  - Text with no tokens returns `0n`. The result is always in `0n .. 2n**64n - 1n`.

## L2 · Hamming distance and near-duplicates

- `hammingDistance(a: bigint, b: bigint): number` counts the bits where `a` and `b` differ. Both must be in the unsigned 64-bit range, or throw a `RangeError`.
- `isNearDuplicate(a, b, maxDistance = 3): boolean` is `hammingDistance(a, b) <= maxDistance`.
- A one-word edit in a paragraph should give a small distance (a few bits). Unrelated paragraphs land near 32, which is what two random 64-bit values give.

## L3 · Index for fast lookup by bit blocks

- `new SimHashIndex(maxDistance = 3, blocks = maxDistance + 1)`.
  - `maxDistance` must be an integer in `0..63`. `blocks` must be an integer with `maxDistance < blocks <= 64`. Otherwise throw a `RangeError`.
  - Split the 64 bits into `blocks` contiguous ranges, starting from bit 0. Widths are `floor(64 / blocks)`, and the first `64 % blocks` ranges get one extra bit.
- `add(id: string, hash: bigint)`: store the hash and put `id` into one table per block, keyed by that block's value. An existing id throws an `Error` whose message contains `"duplicate"`. A hash outside the 64-bit range throws a `RangeError`.
- `query(hash): Array<{ id, distance }>`: collect the ids that match the query in **at least one block**, compute their exact distance, and return the ones with `distance <= maxDistance`, sorted by distance, then id.
- `lastQueryCandidates` is the number of distinct ids whose distance the last `query` computed. With 2,000 random hashes, a query should check far fewer than 2,000.
- `size` is the number of stored hashes.

Why this works (pigeonhole): if two hashes differ in at most `k` bits and you cut them into more than `k` blocks, at least one block has no differing bit, so it matches exactly.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
