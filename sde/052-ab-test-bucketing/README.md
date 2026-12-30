# 052 · A/B experiment assignment

**Topic:** hashing, experimentation platforms, statistics · **Asked at:** Flipkart, Swiggy, Meesho, Booking.com, Microsoft, Optimizely-style platform teams

Build the core of an experimentation platform: put each user into a variant deterministically, keep experiments in the same "layer" from overlapping, and detect when the observed traffic split is broken. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 052                # your code
npm run test:solution -- 052   # the reference solution
```

---

## L1 · Deterministic weighted assignment

```ts
const exp = {
  id: 'checkout-button',
  variants: [
    { name: 'control', weight: 50 },
    { name: 'treatment', weight: 50 },
  ],
};
assignVariant(exp, 'user-42'); // 'treatment', and the same answer every time
```

- `hashToUnit(key: string): number` returns a number in `[0, 1)`. Same input, same output, on every machine. Any good hash works (the reference uses the first 4 bytes of SHA-256 from `node:crypto`, divided by 2^32). Don't use `Math.random`.
- `assignVariant(experiment, userId): string` hashes `` `${experiment.salt ?? experiment.id}:${userId}` ``, scales the result by the total weight, and walks the variants in order until the cumulative weight is greater than the point.
- Weights are relative (50/50 and 1/1 mean the same). A variant with weight 0 is never chosen.
- Including the experiment id in the hash makes experiments independent: being in `treatment` for one experiment says nothing about another. Changing `salt` reshuffles all users.
- Throw a `RangeError` if there are no variants, a weight is negative or not finite, two variants share a name, or the total weight is 0.

## L2 · Mutually exclusive layers

Two experiments that touch the same thing (say, two checkout button colours) must never run on the same user. A **layer** splits users into `totalBuckets` buckets, and each experiment owns a contiguous range of buckets. A user is in at most one experiment per layer.

- `new ExperimentLayer(id: string, totalBuckets = 1000)`. `totalBuckets` must be an integer of at least 1, or throw a `RangeError`.
- `bucketOf(userId): number` is `Math.floor(hashToUnit(`${layerId}:${userId}`) * totalBuckets)`. Use the layer id, not the experiment id, so different layers are independent.
- `addExperiment(experiment, bucketCount): BucketRange` allocates a range `{ experimentId, start, end }` (`start` inclusive, `end` exclusive) using **first fit**: the lowest-numbered free gap that is big enough.
  - Throw an `Error` whose message contains `exists` if the id is already in the layer.
  - Throw a `RangeError` if `bucketCount` is not an integer of at least 1, or if no gap is big enough (message contains `space`).
- `removeExperiment(id): boolean` frees its range and returns whether it existed.
- `ranges(): BucketRange[]` lists all ranges sorted by `start`.
- `assign(userId): { experimentId, variant } | null` finds the experiment that owns the user's bucket and returns `assignVariant(experiment, userId)` for it, or `null` if the bucket is free.

## L3 · Sample ratio mismatch (SRM) check

If you planned 50/50 and got 50,500 vs 49,500 users, something is broken (a redirect that loses users, a bot filter, a crash in one variant). The results of that experiment can't be trusted. Detect it with a chi-square goodness-of-fit test.

- `chiSquarePValue(x: number, df: number): number` returns the probability that a chi-square variable with `df` degrees of freedom is at least `x`. This is the regularised upper incomplete gamma function `Q(df / 2, x / 2)`. Must be accurate to about 1e-4. Throw a `RangeError` if `df` is not an integer of at least 1 or `x < 0`.
  - Hint: use the series expansion when `x < a + 1` and a continued fraction otherwise (as in *Numerical Recipes*), with a Lanczos approximation for `ln Γ`. For `df = 2` the answer is exactly `exp(-x / 2)`, which is useful for checking.
- `srmCheck(observed, expectedWeights, alpha = 0.001): { chiSquare, degreesOfFreedom, pValue, mismatch }`
  - `expected[v] = totalObserved * weight[v] / totalWeight`, and `chiSquare = Σ (observed - expected)² / expected`.
  - `degreesOfFreedom` is the number of variants minus 1. `mismatch` is `pValue < alpha`.
  - Throw a `RangeError` for fewer than 2 variants, a weight that isn't greater than 0, a count that isn't a non-negative integer, or zero total observations (message contains `observations`).
  - Throw an `Error` whose message contains `match` if the variant names in `observed` and `expectedWeights` differ.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
