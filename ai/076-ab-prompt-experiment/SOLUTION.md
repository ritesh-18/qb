# 076 · Prompt A/B Experiment: Solution and analysis

## Why interviewers ask this

- **Offline evals don't tell the whole story.** A prompt can score better on your eval set and still make users less happy. Companies with LLM products (and experimentation platforms such as Statsig, LaunchDarkly, Optimizely and GrowthBook) run online A/B tests on prompts and models the same way they test any feature.
- **It tests two skills at once:** systems design (stable assignment without a database lookup, counting exposures correctly) and basic statistics (is a 3-point difference real?).
- **It catches common analysis errors:** counting page views instead of users, counting outcomes from users who never saw the change, and declaring victory on noise.

**What they expect from a 2-year AI engineer:** hash-based bucketing that's stable and independent across experiments (L1), clean per-user counting (L2), and a correct two-proportion z-test with an honest explanation of what a p-value means (L3). You aren't expected to be a statistician. You are expected to know when to ask one, and to know about peeking and multiple comparisons.

## The key idea

**Assignment is a pure function of (experiment, user).**

```
"summary-prompt-v2:user-42" ──fnv1a──▶ h ──% 10000──▶ bucket, say 8551
                                     point = 8551 / 10000 × totalWeight
weights  control=1  new-prompt=1  →  [0 ──── 1) control   [1 ──── 2) new-prompt
point = 0.8551 × 2 = 1.71  →  new-prompt
```

No stored assignment table is needed: any server, any time, computes the same answer. Salting with the experiment id means a user who is in "treatment" for one experiment is equally likely to be in either group of another one, so experiments don't contaminate each other.

**Significance asks: if the two prompts were really equal, how surprising is this gap?** The z-score measures the gap in units of its standard error. The p-value is the probability of a gap at least that large when there's no real difference.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Assignment | FNV-1a hash of `id:user`, 10,000 buckets, weighted ranges. Validate variants. |
| L2 | Exposure and outcome tracking | The unit is a user. Exposure is idempotent. A conversion is "any success". Outcomes require exposure. |
| L3 | Two-proportion z-test | Pooled standard error, two-sided p-value, explicit handling of zero variance. |

### Why count users, not events
If one power user generates 500 thumbs-ups, counting events lets them decide the experiment. Statistical tests assume independent samples, and a user's repeated actions aren't independent. Counting each user once fixes both.

### Why outcomes need an exposure
Users who never saw the new prompt can't be affected by it. Including them dilutes the effect and biases the result. In real systems, "exposure" is logged at the moment the variant is actually used, not when the user is assigned.

### Why two-sided
A new prompt can make things worse. A two-sided test detects a change in either direction, which is the safe default for shipping decisions.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The key parts:

```ts
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193); // 32-bit multiply; plain * loses precision
  }
  return h >>> 0;                  // unsigned
}

assign(userId: string): string {
  const bucket = fnv1a(`${this.id}:${userId}`) % BUCKETS;
  const point = (bucket / BUCKETS) * this.total;
  let cum = 0;
  for (const v of this.variants) {
    cum += v.weight;
    if (point < cum) return v.name;
  }
  return this.variants[this.variants.length - 1]!.name;
}

export function twoProportionZTest(c1, n1, c2, n2, alpha = 0.05): Significance {
  const p1 = c1 / n1, p2 = c2 / n2;
  const pooled = (c1 + c2) / (n1 + n2);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2));
  const lift = p1 === 0 ? (p2 === 0 ? 0 : Infinity) : (p2 - p1) / p1;
  if (se === 0) return { z: 0, pValue: 1, significant: false, lift };
  const z = (p2 - p1) / se;
  const pValue = Math.min(1, 2 * (1 - normalCdf(Math.abs(z))));
  return { z, pValue, significant: pValue < alpha, lift };
}
```

Worked example from the tests: 100/1000 vs 130/1000. Pooled p = 0.115, se = √(0.115 × 0.885 × 0.002) ≈ 0.01427, z = 0.03 / 0.01427 ≈ 2.10, p ≈ 0.035. Significant at 5%, not at 1%.

## Complexity

- `fnv1a`: O(length of the string).
- `assign`: O(key length + number of variants).
- `recordExposure`, `recordOutcome`: O(1) average.
- `results`, `analyze`: O(exposed users). In production you keep running counters per variant instead.
- Memory: O(exposed users).

## Common mistakes

1. **Using `Math.random()` for assignment.** Users flip between variants on each visit, and the experience and the data are both broken.
2. **Hashing only the user id.** Every experiment then puts the same users in "treatment", so experiments interfere.
3. **Plain `*` in FNV.** JavaScript numbers lose precision above 2⁵³. `Math.imul` does a true 32-bit multiply.
4. **Counting events instead of users,** or counting outcomes from unexposed users.
5. **Peeking.** Checking the p-value every hour and stopping when it first drops below 0.05 raises the false positive rate far above 5%. Fix the sample size in advance, or use a sequential testing method designed for continuous monitoring.
6. **Testing many variants at α = 0.05 each.** With several comparisons, some will look significant by chance. Use a correction such as Bonferroni (α divided by the number of comparisons).
7. **Treating "not significant" as "no difference".** It may mean the test didn't have enough users to detect it.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| fnv1a reference values | The hash is exactly FNV-1a, so other services can reproduce assignments. |
| same user, same variant, across instances | Stateless determinism. |
| split close to 90/10 | Weights are respected. |
| different experiments are independent | Salting with the experiment id. |
| validation | Bad configs fail at construction. |
| exposures counted once | Users, not visits. |
| convert at most once | One user can't dominate. |
| outcome without exposure | Data-quality guard. |
| normalCdf values | The approximation is correct. |
| 10% vs 13% significant, 10% vs 11% not | The formula and the alpha threshold. |
| zero variance, invalid input | Edge cases don't produce NaN. |
| analyze with a simulated true effect | The whole pipeline finds a real 2× effect and ignores an equal variant. |

## How to test

```bash
cd practice/ai
npm test -- 076
npx vitest 076                  # watch mode
npx vitest run 076 -t "L2"      # one level
npm run test:solution -- 076
```

## Follow-up questions to expect

- **"How many users do you need?"** It depends on the baseline rate and the smallest effect you care about. A power calculation gives the number before you start. Detecting a change from 10% to 11% needs many more users than 10% to 13%, roughly in proportion to 1/effect².
- **"What outcome do you measure for a prompt?"** Something users do: accepted the suggestion, didn't regenerate, thumbs up (question 077), task completed. Also track guardrail metrics like latency, cost and safety flags, so a "win" doesn't secretly double cost.
- **"How do you roll out the winner safely?"** Ramp weights (1% → 10% → 50% → 100%) while watching guardrails. With two variants and the winner last, raising its weight only moves users from control into the winner. Users already seeing the winner stay there, because their bucket stays above the (now lower) boundary.
- **"LLM outputs are random. Does that break the test?"** No. The randomness is part of each variant's behaviour, and the test compares average outcomes across many users. It does mean you need enough users.
- **"Can you use an LLM judge instead of users?"** For offline comparison, yes (pairwise judging). It's faster and cheaper, but it measures what the judge prefers, which isn't always what users prefer. Teams use both.
