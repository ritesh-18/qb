# 029 · Bloom filter: Solution and analysis

## Why interviewers ask this

- **It's the go-to answer for "check membership cheaply at huge scale".** "Has this user already seen this post?", "is this username taken?", "is this URL malicious?", "does this disk file contain this key?" Cassandra, RocksDB and HBase keep a bloom filter per data file to avoid disk reads (question 028). Chrome used one for its Safe Browsing list. CDNs use them to avoid caching one-hit wonders.
- **It tests whether you can reason about trade-offs with numbers.** "How much memory for 100 million items at 1% error?" is a common question. You should be able to derive or remember the formula and get roughly 120 MB (about 9.6 bits per item).
- **It tests hashing basics:** why you need several independent hashes, how to get them cheaply, and why the output must be unsigned and well spread.

**At SDE-2 level, they expect you to:** implement L1 in about 15 minutes, explain why there are no false negatives but there are false positives, size a filter from n and p, and know the limits (no delete without counters, no listing of items).

## The key idea

An array of m bits, all 0. Each item is hashed to k positions.

```
 add('apple')   → positions 3, 9, 14     bits: 0001000001000010...
 add('banana')  → positions 1, 9, 20     bits: 0101000001000010.....1

 mightContain('cherry') → positions 3, 7, 20 → bit 7 is 0 → definitely NOT added
 mightContain('grape')  → positions 1, 3, 14 → all 1 (set by other items) → "probably" (false positive)
```

- **No false negatives:** adding only ever sets bits to 1, so an added item's bits stay 1 forever.
- **False positives:** other items may have set all k bits of an item you never added.
- **Why k hashes and not 1?** With one hash, a single collision is enough for a false positive. With k, all k positions must collide. But each item also sets more bits, filling the array faster. The best k balances the two: `k = (m/n) ln 2`, at which point about **half the bits are set**.

### Where the sizing formula comes from

After n items with k hashes each, the chance that a given bit is still 0 is about `e^(-kn/m)`. A false positive needs all k bits set: `p ≈ (1 - e^(-kn/m))^k`. Minimising over k gives `k = (m/n) ln 2` and `m = -n ln p / (ln 2)²`. Handy numbers to remember:

| target p | bits per item | k |
| --- | --- | --- |
| 10% | ~4.8 | 3 |
| 1% | ~9.6 | 7 |
| 0.1% | ~14.4 | 10 |

Every 10x improvement in accuracy costs about 4.8 more bits per item. A `Set` of 100 million 20-character strings needs several gigabytes. A 1% bloom filter for them is about 120 MB.

### Getting k hashes from two

Computing k separate hash functions is slow. Kirsch and Mitzenmacher showed that `g_i(x) = h1(x) + i × h2(x) mod m` behaves as well as k independent hashes for bloom filters. Make `h2` odd so the positions don't all collapse to one when `h2` is a multiple of `m`'s factors. Guava's `BloomFilter` and many others use this trick.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | add, mightContain | `Uint32Array` bit array. FNV-1a with a finaliser for spread, double hashing for k positions. `>>> 0` keeps values unsigned. |
| L2 | sizing, measured vs. expected FP rate | Closed-form `m` and `k`. Measure with probes that were never added. `fillRatio` near 0.5 confirms the sizing. |
| L3 | counting filter, union | 8-bit counters that saturate. Union is a word-by-word OR, which only works for identical `m`, `k` and hash functions. |

### Why do counters saturate instead of wrapping?

A `Uint8Array` slot at 255 that is incremented wraps to 0. A 0 counter means "definitely absent", so every item using that slot would suddenly give false negatives, breaking the one guarantee a bloom filter has. Saturating at 255 and never decrementing from there keeps the guarantee: worst case, that slot stays "set" forever and adds a few false positives.

### The danger of `remove`

If you remove an item that was never added but happened to be a false positive, you decrement counters that belong to *other* items, and they may become false negatives. Only remove items you know you added (for example, ones confirmed by the source of truth).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function positions(item: string, m: number, k: number): number[] {
  const h1 = hash32(item, 0);
  const h2 = hash32(item, 0x9e3779b9) | 1;            // odd
  const out = new Array<number>(k);
  for (let i = 0; i < k; i++) out[i] = ((h1 + Math.imul(i, h2)) >>> 0) % m;
  return out;
}

add(item: string): void {
  for (const p of positions(item, this.bitCount, this.hashCount)) this.words[p >>> 5]! |= 1 << (p & 31);
  this.added++;
}

mightContain(item: string): boolean {
  for (const p of positions(item, this.bitCount, this.hashCount)) {
    if ((this.words[p >>> 5]! & (1 << (p & 31))) === 0) return false;   // one 0 bit = definitely absent
  }
  return true;
}

static optimalParams(n: number, p: number): BloomOptions {
  const bits = Math.ceil((-n * Math.log(p)) / (Math.LN2 * Math.LN2));
  const hashes = Math.max(1, Math.round((bits / n) * Math.LN2));
  return { bits, hashes };
}
```

`p >>> 5` is the word index (divide by 32) and `p & 31` is the bit inside the word.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `add`, `mightContain`, `remove` | O(k + length of item) | Hashing the string dominates. |
| `optimalParams` | O(1) | |
| `fillRatio` | O(m / 32) | Popcount per word. |
| `union` | O(m / 32) | |
| Space | m bits (`BloomFilter`), m bytes (`CountingBloomFilter`) | A counting filter is 8x bigger. 4-bit counters are common in practice. |

## Common mistakes

1. **Signed integer bugs.** JavaScript bitwise operators return signed 32-bit numbers. A negative hash `% m` gives a negative index. Use `>>> 0`.
2. **Using `Math.imul`-free multiplication** (`h * 16777619`). It loses precision above 2^53 and gives poor hashes. Use `Math.imul`.
3. **A weak second hash**, for example `h2 = h1 + 1`. All items then use nearly the same positions and the false positive rate is far above the formula.
4. **Measuring the FP rate with items you added.** That measures nothing: they're always true. Probe with items you never added.
5. **Wrapping counters** in the counting filter (see above).
6. **Deleting from a plain bloom filter** by clearing bits. That clears bits other items share and creates false negatives.
7. **Union of filters with different sizes or hashes.** The OR is meaningless if the same item maps to different positions in each.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| empty filter, finds what was added | The basic contract. |
| no false negatives over 1,000 items | The one guarantee, checked across many hash positions (catches mistake 1). |
| invalid options | Input validation. |
| `optimalParams` exact numbers | The formula and the rounding (ceil for m, round for k). |
| measured rate under 2% at 1% target | Your hashes spread well enough (catches mistakes 2 and 3). |
| expected rate ≈ 0.01 | The formula with the current item count. |
| fill ratio about 0.5 | The "half the bits set" property of an optimal filter. |
| overfilling makes it much worse | Why capacity planning matters. |
| counting remove, double add | Counters really count. |
| saturation | Mistake 5. |
| union contains both, inputs unchanged | Union is a new filter. |
| incompatible union throws | Mistake 7. |

## How to test

```bash
cd practice/sde
npm test -- 029
npx vitest 029                  # watch mode
npx vitest run 029 -t "L2"      # one level
npm run test:solution -- 029
```

## Follow-up questions to expect

- **"The number of items keeps growing. What now?"** A fixed filter gets worse as it fills. A *scalable bloom filter* adds a new, larger filter when the current one reaches capacity and checks all of them (RedisBloom's `BF.ADD` does this). Or rebuild periodically from the source of truth.
- **"How would you share one filter across 50 servers?"** Use RedisBloom so every server queries the same filter, or build the filter offline and ship the bytes to each server (it's just a bit array plus m and k). Union makes it easy to merge filters built in parallel, for example one per Spark partition.
- **"Bloom filter vs. cuckoo filter?"** A cuckoo filter stores small fingerprints in a hash table. It supports delete, often uses less space below about 3% FP rate, and has faster lookups. It can fail to insert when very full. Bloom filters are simpler and never fail to insert.
- **"Where does a false positive hurt?"** Only in wasted work: a disk read that finds nothing, a database check that says "not taken". Design so a "probably yes" is always confirmed against the source of truth, and a "no" can be trusted. Never use a bloom filter alone where a false positive would block a real user, like rejecting a username without checking the database.
- **"How do you avoid an attacker filling the filter on purpose?"** If inputs come from users, an attacker who knows your hash function can craft items that set chosen bits. Use a keyed hash (for example SipHash with a secret seed) for public-facing filters.
