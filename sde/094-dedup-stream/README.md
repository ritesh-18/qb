# 094 · Stream deduplication

**Topic:** streaming, probabilistic data structures · **Asked at:** data platform and event pipeline loops (Uber, LinkedIn, Confluent, Razorpay, PhonePe, Hotstar)

Message queues deliver **at least once**, so the same event can arrive more than once. Build three dedupers of increasing realism: an exact one, a time-windowed one with bounded memory, and an approximate one built from rotating Bloom filters. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 094                 # your code
npm run test:solution -- 094    # the reference solution
```

---

## L1 · Exact dedupe by id

```ts
const d = new ExactDeduper();
d.accept('a');   // true  (first time)
d.accept('b');   // true
d.accept('a');   // false (duplicate)
d.size;          // 2

dedupe([{ id: 'x', v: 1 }, { id: 'x', v: 2 }, { id: 'y', v: 3 }], (e) => e.id);
// [{ id: 'x', v: 1 }, { id: 'y', v: 3 }]
```

- `ExactDeduper.accept(id)` returns `true` the first time it sees `id` and `false` every time after. `size` is the number of distinct ids seen.
- Ids are compared as exact strings: case-sensitive, and the empty string is a valid id.
- `dedupe(items, keyOf)` takes **any iterable** and returns an array that keeps the **first** item for each key, in input order.

## L2 · Time-window dedupe with a fake clock and a memory bound

`new WindowDeduper({ windowMs, maxKeys, now })`

- `accept(id)` returns `false` if the same id was **accepted** less than `windowMs` ago, otherwise it records the id with the current time and returns `true`.
  - An id accepted at time `t` is a duplicate while `now < t + windowMs`. At exactly `t + windowMs` it's accepted again.
  - A rejected duplicate does **not** reset or extend the window.
- `size` is the number of ids currently remembered (not yet expired).
- **Memory bound:** never remember more than `maxKeys` ids. If accepting a new id would exceed it, forget the **oldest** remembered id and add 1 to `forcedEvictions`. Ids that expire normally don't count as forced evictions.
- `windowMs <= 0` or `maxKeys` not an integer `>= 1` throws `RangeError`.
- Expiry must be cheap: don't scan every key on every call (the tests run 100k events).

## L3 · Approximate dedupe with Bloom filters and rotating windows

**`BloomFilter`**

- `new BloomFilter(bits, hashes)`: both must be integers `>= 1`, or `RangeError`. Expose `bits` and `hashes` as read-only fields.
- `add(key)` and `has(key)`. `has` may return a false positive but **never** a false negative.
- `BloomFilter.optimal(expectedItems, falsePositiveRate)` returns `{ bits, hashes }` with `bits = ceil(-n·ln(p) / (ln 2)²)` and `hashes = max(1, round((bits / n)·ln 2))`. It throws `RangeError` if `n < 1` or `p` is not strictly between 0 and 1. For `n = 1000, p = 0.01` that's `{ bits: 9586, hashes: 7 }`.
- With optimal sizing and `n` items added, the measured false positive rate must stay under about 2.5× the target (the test uses 1000 items, `p = 0.01`, and 10,000 probes). Use any reasonable hash; FNV-1a with double hashing works.

**`RotatingBloomDeduper`**: `new RotatingBloomDeduper({ windowMs, expectedPerWindow, falsePositiveRate, now })`

- Time is split into windows numbered `floor(now / windowMs)`. Keep two filters, `current` and `previous`, each sized with `BloomFilter.optimal(expectedPerWindow, falsePositiveRate)`.
- When the window number goes up by exactly 1, `previous = current` and `current` becomes a new empty filter. If it goes up by more than 1, both filters are replaced with empty ones.
- `accept(id)`: rotate if needed, then return `false` if either filter has `id`; otherwise add it to `current` and return `true`.
- So a duplicate is always rejected for at least `windowMs` after it was first accepted, and an id is always forgotten once two window numbers have passed.
- `memoryBits()` returns the total bits of both filters. It doesn't change however much traffic arrives.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
