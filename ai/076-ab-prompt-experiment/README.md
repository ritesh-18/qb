# 076 · Prompt A/B Experiment

**Topic:** experimentation, statistics · **Why it matters:** "the new prompt feels better" isn't evidence. Teams ship prompt changes the same way they ship product changes: split users, measure an outcome, and check that the difference is real and not noise.

Build a small A/B testing engine for prompt variants. No randomness: assignment comes from a hash. Write your code in `src/index.ts`.

```bash
npm test -- 076
npm run test:solution -- 076
```

---

## L1 · Deterministic assignment

```ts
const exp = new Experiment('summary-prompt-v2', [
  { name: 'control', weight: 1 },
  { name: 'new-prompt', weight: 1 },
]);
exp.assign('user-42'); // always the same answer for this user and this experiment
```

- `fnv1a(s)` returns the 32-bit **FNV-1a** hash of `s` as an unsigned integer. Start with offset `0x811c9dc5`; for each UTF-16 code unit, XOR it in, then multiply by the prime `0x01000193` modulo 2³² (use `Math.imul`), and return `h >>> 0`. `fnv1a('hello') === 0x4f9f2cab`.
- `new Experiment(id, variants)`:
  - at least 2 variants, otherwise `RangeError`;
  - every weight must be a positive finite number, otherwise `RangeError`;
  - duplicate names throw an `Error` containing `"duplicate"`.
- `assign(userId)`:
  1. `bucket = fnv1a(id + ':' + userId) % 10000`
  2. `point = bucket / 10000 × totalWeight`
  3. walk the variants in order, adding up weights, and return the first variant whose running total is **greater than** `point`.
- Including the experiment id in the hash makes each experiment's split independent of the others.

## L2 · Exposures, outcomes and rates

- `recordExposure(userId)` records that the user **saw** their variant and returns the variant name. Repeat exposures of the same user count once.
- `recordOutcome(userId, success)` records the result (for example "user accepted the summary"). A user who was never exposed throws an `Error` containing `"not exposed"`. A user **converts at most once**: any `true` makes them a conversion, and later `false` outcomes don't undo it.
- `results()` returns one entry per variant, in constructor order: `{ variant, exposures, conversions, rate }`, with `rate = conversions / exposures`, or `0` when there are no exposures.

## L3 · Is the difference significant?

- `normalCdf(x)`: the standard normal cumulative distribution function. Use the Abramowitz–Stegun approximation of `erf` (formula 7.1.26), accurate to about 1e-7.
- `twoProportionZTest(c1, n1, c2, n2, alpha = 0.05)` compares control (`c1` conversions out of `n1`) with treatment (`c2` of `n2`):
  - `p1 = c1/n1`, `p2 = c2/n2`, pooled `p = (c1+c2)/(n1+n2)`
  - `se = sqrt(p(1-p)(1/n1 + 1/n2))`, `z = (p2 - p1) / se`
  - two-sided `pValue = 2 × (1 - normalCdf(|z|))`, `significant = pValue < alpha`
  - `lift = (p2 - p1) / p1`. If `p1` is 0, lift is `0` when `p2` is also 0, otherwise `Infinity`.
  - If `se` is 0 (both groups at 0% or both at 100%), return `{ z: 0, pValue: 1, significant: false, lift }`.
  - `n1` or `n2` ≤ 0, or conversions outside `[0, n]`, throw `RangeError`.
- `analyze(control, alpha?)` runs the test for every non-control variant against `control` and returns `{ variant, z, pValue, significant, lift }[]` in constructor order. An unknown control name throws an `Error` containing `"unknown variant"`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
