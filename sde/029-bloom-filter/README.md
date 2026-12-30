# 029 · Bloom filter

**Topic:** probabilistic data structures, hashing, space/accuracy trade-offs · **Asked at:** infra and data teams (Google, Meta, Akamai, Cloudflare, Flipkart, Hotstar)

Build a bloom filter: a tiny bit array that answers "have I seen this item?" with **"definitely not"** or **"probably yes"**. It uses far less memory than a set, at the cost of occasional false positives. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 029          # your code
npm run test:solution -- 029   # the reference solution
```

---

## L1 · `add` and `mightContain` with k hashes

```ts
const f = new BloomFilter({ bits: 1024, hashes: 3 });
f.add('apple');
f.mightContain('apple');   // true  (always, for anything added)
f.mightContain('cherry');  // false (almost always), true would be a false positive
f.count;                   // 1
```

- `new BloomFilter({ bits, hashes })`: `bits` (m) is the size of the bit array, `hashes` (k) is how many positions each item sets. Both must be integers ≥ 1, otherwise `RangeError`.
- `add(item)` sets k bits. `mightContain(item)` returns `true` only if all k bits are set.
- **No false negatives, ever:** anything added must always return `true`.
- `bitCount`, `hashCount` and `count` (number of `add` calls, duplicates included).
- Store bits in a typed array (`Uint8Array` or `Uint32Array`), not an array of booleans.
- You need k different hash functions. A cheap, standard trick: compute two hashes `h1`, `h2` and use `(h1 + i * h2) mod m` for `i = 0..k-1`. Use any decent 32-bit string hash (FNV-1a is short and fine) and make sure results are unsigned (`>>> 0`).

## L2 · Choosing m and k, and measuring the false positive rate

- `BloomFilter.optimalParams(n, p)` returns `{ bits, hashes }` for `n` expected items and a target false positive rate `p`:
  - `bits = ceil(-n × ln(p) / (ln 2)²)`
  - `hashes = max(1, round((bits / n) × ln 2))`
  - Example: `optimalParams(1000, 0.01)` is `{ bits: 9586, hashes: 7 }`.
  - `n` must be an integer ≥ 1 and `p` strictly between 0 and 1, otherwise `RangeError`.
- `BloomFilter.forCapacity(n, p)` creates a filter with those parameters.
- `expectedFalsePositiveRate()` returns `(1 - e^(-k × count / m))^k`.
- `fillRatio()` returns the fraction of bits that are set (0 to 1).
- `measureFalsePositiveRate(filter, probes)` returns the fraction of `probes` for which `filter.mightContain` is true (0 for an empty list). Pass items you never added to measure the real rate.
- A filter sized for 1,000 items at 1% should measure under 2% with 1,000 items in it.

## L3 · Counting filter with delete, and union

- `CountingBloomFilter` has the same constructor, `add` and `mightContain`, plus `remove(item): boolean`.
  - Each slot is an **8-bit counter** instead of a bit. `add` increments k counters, `remove` decrements them.
  - `remove` of an item that is definitely absent (`mightContain` is false) returns `false` and changes nothing. Otherwise it decrements and returns `true`.
  - Counters **saturate at 255**: they never wrap around to 0, and a counter at 255 is never decremented again (its true value is unknown, so lowering it could cause false negatives).
- `filter.union(other)` returns a **new** `BloomFilter` containing everything in both (bitwise OR), with `count` equal to the sum. The inputs are not changed. If `bits` or `hashes` differ, throw an `Error` whose message contains `incompatible`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
