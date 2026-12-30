# 052 · A/B experiment assignment: Solution and analysis

## Why interviewers ask this

- **Every product company runs experiments.** Flipkart, Swiggy, Booking.com, Netflix and Microsoft all have internal experimentation platforms. The assignment service sits on the hot path of every request, so it has to be fast, stateless and deterministic.
- **It tests hashing beyond "use a hash map".** You need to know why `Math.random()` is wrong (a user would flip between variants on every page load), why the experiment id belongs in the hash, and how to split a hash into weighted ranges.
- **It has a statistics angle that separates people.** Most candidates can build L1. Fewer know that a broken traffic split (sample ratio mismatch) silently invalidates results, and fewer still can compute a p-value.

**At SDE-2 level, they expect you to:** write L1 quickly with a stable hash and no stored state, explain layers and why they exist, and know what SRM is and how to detect it, even if you look up the gamma function details.

## The key idea

Hash the user into a point on `[0, 1)`, then cut that line into pieces sized by weight:

```
 hashToUnit("checkout-button:user-42") = 0.73

 0 ───────── 0.1 ─────────────── 0.4 ──────────────────────────── 1
 |    a (1)   |       b (3)        |              c (6)            |
                                                ▲ 0.73 → "c"
```

No database lookup, no stored assignment. Any server computes the same answer for the same user.

Layers add a second hash on top:

```
 layer "ui", 100 buckets, bucket = hash("ui:user-42") * 100

 0          30                  80        100
 [  exp a   ][      exp b       ][  free  ]
```

A user's bucket picks the experiment (or none). A separate hash, keyed by the experiment id, picks the variant inside it. Because the two hashes use different keys, the variant split inside an experiment is not correlated with the bucket.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Weighted variant assignment | `hash(salt:user)` scaled by total weight. Stateless and deterministic. The salt (default: experiment id) keeps experiments independent. |
| L2 | Layers with bucket ranges | One hash per layer picks a bucket. Experiments own contiguous ranges, allocated first fit. Different layers use different hash keys, so they are independent. |
| L3 | SRM check | Chi-square goodness of fit with p-value from the incomplete gamma function. Strict default `alpha = 0.001` because SRM checks run on every experiment, often every day. |

### Why put the experiment id in the hash?

If you hashed only the user id, the same 50% of users would be in `treatment` for every experiment. Their behaviour from experiment 1 would leak into experiment 2's results. Prefixing with the experiment id makes each experiment's split independent. The tests check this directly: two 50/50 experiments overlap on about 25% of users.

The `salt` lets you **reshuffle** users. If an experiment had a bug and you restart it, users who saw the broken version may behave differently (a "carry-over" effect). A new salt gives you a fresh random split.

### Why layers?

Without layers, two experiments on the same button could both apply to one user, and you'd have no idea which change caused what. Google's 2010 paper "Overlapping Experiment Infrastructure" describes this design: experiments that might interfere share a layer and are mutually exclusive. Experiments in different layers overlap freely, which lets you run many experiments on the same traffic.

### Why first fit and contiguous ranges?

Contiguous ranges are easy to reason about and to show in a dashboard. First fit reuses gaps left by finished experiments. The trade-off: gaps can be fragmented, so a large experiment may not fit even if enough total buckets are free. Real systems often allocate a random set of buckets instead, which avoids fragmentation but is harder to visualise.

One more subtlety: **don't reuse a just-freed range immediately in production.** Users from the old experiment would carry its effects into the new one. Platforms often "cool down" freed buckets or re-salt the layer.

### Why chi-square?

You have counts per variant and expected proportions. The chi-square goodness-of-fit test asks: if traffic really were split by these weights, how surprising would counts like these be? The p-value is that probability. A tiny p-value means the split is very unlikely to be random noise.

The p-value of a chi-square statistic `x` with `k` degrees of freedom is `Q(k/2, x/2)`, the regularised upper incomplete gamma function. For two variants (`k = 1`) a statistic of 3.84 gives p = 0.05. With 10,000 users, a 51/49 split gives `x = 4`, p ≈ 0.046. With 100,000 users the same 50.5/49.5 split gives `x = 10`, p ≈ 0.0016. Big experiments detect small imbalances, which is the point.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function hashToUnit(key: string): number {
  const digest = createHash('sha256').update(key).digest();
  return digest.readUInt32BE(0) / 2 ** 32;           // [0, 1)
}

export function assignVariant(experiment: Experiment, userId: string): string {
  const total = validateVariants(experiment.variants);
  const point = hashToUnit(`${experiment.salt ?? experiment.id}:${userId}`) * total;
  let cumulative = 0;
  for (const v of experiment.variants) {
    cumulative += v.weight;
    if (point < cumulative) return v.name;          // strict <, so weight 0 is never chosen
  }
  return [...experiment.variants].reverse().find((v) => v.weight > 0)!.name;
}

// First fit in ExperimentLayer.addExperiment
let cursor = 0;
for (const r of this.ranges()) {                   // sorted by start
  if (r.start - cursor >= bucketCount) break;      // gap before r is big enough
  cursor = r.end;
}
if (cursor + bucketCount > this.totalBuckets) throw new RangeError('not enough free space in layer');

// SRM
for (const n of names) {
  const expected = (totalObserved * expectedWeights[n]!) / totalWeight;
  chiSquare += (observed[n]! - expected) ** 2 / expected;
}
const pValue = chiSquarePValue(chiSquare, names.length - 1);   // gammaQ(df/2, x/2)
```

The gamma function code (Lanczos for `ln Γ`, series and continued fraction for `Q`) is standard numerical code. In an interview it's fine to say "I'd use a stats library for the p-value" and focus on the statistic. Knowing that `df = 2` gives `exp(-x/2)` is a nice way to sanity-check it.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `hashToUnit` | O(length of key) | SHA-256 is fast enough for request paths. Murmur3 or xxHash are cheaper. |
| `assignVariant` | O(v) | v = number of variants, usually 2 to 5. Binary search over cumulative weights if v is large. |
| `bucketOf` | O(1) | One hash. |
| `addExperiment` | O(e log e) | e = experiments in the layer (sort the ranges). |
| `assign` | O(e) | Could be O(1) with a bucket → experiment array of size `totalBuckets`. |
| `srmCheck` | O(v) | Plus a fixed number of iterations for the gamma function. |
| Space | O(e) per layer | No per-user state at all. |

## Common mistakes

1. **Using `Math.random()` or storing assignments in a database.** Random flips users between variants on every request. A database works but adds latency and a dependency to every request, when a hash gives the same result for free.
2. **Hashing only the user id.** All experiments then share the same split, and their effects contaminate each other.
3. **Using `<=` instead of `<` when walking cumulative weights.** A zero-weight variant at the start gets chosen when the hash is exactly 0.
4. **Using a weak hash such as a simple sum of character codes.** `user-12` and `user-21` collide, and sequential ids cluster into the same bucket. Use a hash with good avalanche behaviour (SHA-256, MurmurHash3, xxHash).
5. **Using the same hash key for the layer bucket and the variant.** Then the variant is a function of the bucket. An experiment that owns buckets 0 to 29 only ever sees hash values below 0.3, so with a 50/50 split every one of its users gets `control`. That's why the layer hashes `layer:user` and the variant hashes `experiment:user`.
6. **Ignoring SRM.** Teams ship features based on experiments whose traffic split was broken. The results look significant but the groups weren't comparable. Microsoft's experimentation team has written publicly about how often SRM shows up in practice.
7. **Running the SRM check with alpha 0.05.** If you run it daily on hundreds of experiments, you'll get many false alarms. A strict threshold such as 0.001 is common.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| hashToUnit is deterministic and in [0, 1) | The foundation. Also checks the output range for bucket maths. |
| splits traffic roughly by weight | Cumulative weight walk is correct for unequal weights. |
| weight 0 is never assigned | Catches the `<=` boundary mistake. |
| different experiments are independent | The experiment id is part of the hash key (about 25% overlap, not 50%). |
| changing the salt reshuffles users | About half of users change variant with a new salt. |
| allocates contiguous ranges / first-fit reuse | Range allocation, including skipping a gap that is too small. |
| a user lands in the experiment that owns their bucket | `assign` agrees with `bucketOf` and `ranges`, and free buckets give `null`. |
| two layers are independent | The layer id is part of the bucket hash. |
| chiSquarePValue known values | The numeric code is correct, including the `df = 2` closed form. |
| computes chi-square and flags mismatch | Statistic and p-value, and how `alpha` changes the verdict. |
| end to end | Real assignments pass the SRM check, tying L1 and L3 together. |

## How to test

```bash
cd practice/sde
npm test -- 052
npx vitest 052                  # watch mode
npx vitest run 052 -t "L2"      # one level
npm run test:solution -- 052
```

## Follow-up questions to expect

- **"How do you roll out from 10% to 50% without reshuffling users?"** Keep the hash and grow the treatment range. Users already in treatment stay there because their point on `[0, 1)` doesn't change. Only users between the old and new cut-off move. This is how feature-flag tools like LaunchDarkly do percentage rollouts.
- **"How does the client get its assignment?"** Either the server computes it and sends it down, or the client SDK downloads the experiment config and hashes locally. Local evaluation avoids a network call. In both cases you log an **exposure event** when the user actually sees the variant, and analysis uses those events, not the raw assignment.
- **"What if the user isn't logged in?"** Use a device or cookie id. When they log in, you have a conflict between the two ids. Most platforms pick one id per experiment (the "randomisation unit") and accept that some users switch.
- **"SRM fired. What do you do?"** Stop trusting the results. Look for causes: a variant that crashes or redirects, bot filtering that treats variants differently, logging that fires at a different point in each variant, or caching that serves one variant more often. Fix it and restart with a new salt.
- **"How do you analyse the results?"** For conversion metrics, a two-proportion z-test or a t-test, with a sample size chosen in advance. Mention the peeking problem (checking every day and stopping when it looks significant inflates false positives), and sequential testing or CUPED variance reduction if you know them.
