# 033 · Koko Eating Bananas: Solution and analysis

## Why interviewers ask this

- **It's the cleanest introduction to "binary search on the answer".** There's no sorted array in the input. The sorted thing is the space of possible answers: speeds 1, 2, 3 and so on, where "too slow" is followed by "fast enough" and it never flips back. Spotting that is the whole question.
- **The pattern is everywhere in real systems.** "What's the smallest number of servers that keeps p99 latency under 200 ms?" "What's the lowest rate limit that still clears the queue by morning?" "Which build first broke the test?" (`git bisect`). All are "find the boundary of a monotonic yes/no question".
- **It reveals whether you think about overflow and bounds.** The upper bound of the search, and the size of the total hour count, are both places where people slip.

**At SDE-2 level, they expect you to:** say "binary search on the speed" within a few minutes, justify why it's monotonic, pick sensible bounds (1 and the largest pile), and code it bug-free. L3 checks that you can reuse the pattern in a new setting.

## The key idea

Define `hoursAt(k)` = sum of `ceil(pile / k)`. As `k` grows, each pile takes the same or fewer hours, so `hoursAt` never increases. That makes "can she finish at speed k?" a **monotonic** yes/no question:

```
 piles = [3, 6, 7, 11], h = 8

 k        1    2    3    4    5    6   ...  11
 hours   27   15   10    8    8    6   ...   4
 ok?      no   no   no  YES  yes  yes  ...  yes
                         ^
                    the first "yes" is the answer
```

Finding the first "yes" in a no-no-no-yes-yes row is exactly the lower-bound search from question 031. Each check costs O(n), and there are log2(max pile) checks, about 30 for 10^9.

## How to recognise this pattern

- The question asks for the **minimum (or maximum) value** that satisfies a condition: "minimum speed", "least capacity", "smallest largest sum".
- Checking a given candidate is easy (often a greedy O(n) pass), but finding the best directly is hard.
- Making the candidate bigger can only make the condition easier to meet (or only harder).

Other problems that use it: 039 (capacity to ship packages), 040 (split array largest sum), "Minimum Number of Days to Make m Bouquets", and "Magnetic Force Between Two Balls".

## Approaches

**1. Try every speed from 1 upwards: O(n · max).** With a 10^9 pile that can mean 10^9 checks.

**2. Smarter linear start: begin at `ceil(sum / h)`.** That's a valid lower bound (she can't eat more than `k` per hour), and it helps in practice, but the worst case is still linear in the range.

**3. Binary search on the speed: O(n log max).** In an interview: "The hours needed only go down as speed goes up, so the set of valid speeds is a suffix of 1..max. I'll binary search for its start. The lower bound is 1. The upper bound is the largest pile, because at that speed each pile takes one hour and `h >= n`."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Smallest speed that works | Lower-bound template over `[1, max pile]` with the check `hoursAt(mid) <= h`. Validate empty input and `h < n`. |
| L2 | 100,000 piles of up to 10^9 | Same algorithm. Confirms O(n log max) and that the hour total (up to 10^14) is handled. |
| L3 | Trains that leave on the hour | Same search over speeds 1..10^7. The check changes: round up every ride but the last, and compare exactly using integer hundredths. |

### Choosing the bounds

- **Low = 1.** Speed 0 is meaningless.
- **High = max(piles).** Any faster speed gives exactly the same hours (one per pile), so searching beyond it is wasted work. Some people use 10^9 as the high bound, which also works and costs one or two extra steps.
- Why we're sure an answer exists: at speed `max(piles)` the hours equal `n`, and we checked `h >= n`.

### The exactness trap in L3

`hour` arrives as a decimal like `2.01`, which floating point can't represent exactly. Comparing `2 + 100000 / 9999999` (about 2.0100000010) with `2.01` is uncomfortably close to rounding error. The solution avoids it: multiply `hour` by 100 and round once to get an integer budget in hundredths of an hour. The comparison `last / s <= left / 100` becomes `100 * last <= left * s`, which uses only integers. It also skips the multiplication when `left` is already huge, so the product never grows past what doubles store exactly.

Many accepted online solutions use floating point with a small tolerance. Mention that it works for the stated limits, then say why you prefer exact integers: tolerances are guesswork, and the bug they cause shows up rarely and is very hard to reproduce.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function hoursAt(piles: number[], k: number): number {
  let hours = 0;
  for (const p of piles) hours += Math.ceil(p / k);
  return hours;
}

export function minEatingSpeed(piles: number[], h: number): number {
  if (piles.length === 0) throw new RangeError('piles must not be empty');
  if (h < piles.length) throw new RangeError('h must be at least piles.length');
  let lo = 1, hi = 0;
  for (const p of piles) if (p > hi) hi = p;   // a loop, not Math.max(...piles): see mistake 2
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (hoursAt(piles, mid) <= h) hi = mid;   // mid works: the answer is mid or smaller
    else lo = mid + 1;                         // too slow: the answer is bigger
  }
  return lo;
}

// L3 check, in integer hundredths of an hour
const canArrive = (s: number): boolean => {
  let whole = 0;
  for (let i = 0; i < n - 1; i++) {
    whole += Math.ceil(dist[i]! / s);
    if (whole * 100 >= budget) return false;
  }
  const left = budget - whole * 100;
  if (left >= 100 * last) return true;
  return 100 * last <= left * s;
};
```

`Math.ceil(p / k)` is safe here because `p` and `k` are below 2^53. In integer languages, write `(p + k - 1) / k` instead.

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `minEatingSpeed` | O(n log M), M = largest pile | O(1) |
| `minSpeedOnTime` | O(n log S), S = 10^7 | O(1) |

## Common mistakes

1. **Using a high bound of `sum(piles)`.** Correct but wasteful, and the sum can overflow 32-bit integers in other languages.
2. **`Math.max(...piles)` on 100,000 elements.** Spreading a huge array into function arguments can throw "Maximum call stack size exceeded" in some engines. Use a loop.
3. **Using `Math.floor(p / k)` or `p / k` instead of the ceiling.** She can't start a second pile in the same hour.
4. **Searching for `hoursAt(k) === h`.** There may be no speed that gives exactly `h` hours. You want the first speed where hours `<= h`.
5. **Overflow of the hour total** in Java or C++ with 32-bit ints: 10^5 piles × 10^9 at speed 1 is 10^14.
6. **L3: rounding up the last ride too.** You don't wait after the final train.
7. **L3: comparing floats directly.** `2 + 100000 / 9999999 <= 2.01` is a rounding-error coin toss. Use integer hundredths.
8. **Forgetting the impossible cases**: `h < piles.length` in L1, and `hour <= dist.length - 1` in L3 (the first rides alone need that many whole hours).

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | Baseline correctness, including "one pile per hour". |
| single pile, all-equal piles | Small edge cases where the ceiling matters. |
| plenty of time | The answer is 1, and the boundary between 1 and 2 is checked exactly. |
| rejects impossible input | `RangeError` for empty piles and `h < n`. |
| 300 random cases vs brute force | Compares with trying every speed. |
| huge piles | Bounds up to 10^9. |
| 100,000 random piles | Performance, and the answer is the exact boundary (`k` works, `k − 1` doesn't). |
| 10^14 total hours | The hour count must not lose precision. |
| `h` equals the number of piles | The answer is the upper bound itself. |
| L3 classic examples and the `2.01` boundary | Catches floating-point comparisons and the `-1` case. |
| single train | No waiting at all, and `hour` below 1. |
| L3 vs brute force | 200 random cases, checked with exact BigInt arithmetic. |
| 100,000 trains | Performance and the exact boundary. |

## How to test

```bash
cd practice/dsa
npm test -- 033
npx vitest 033                  # watch mode
npx vitest run 033 -t "L2"      # one level
npm run test:solution -- 033
```

## Follow-up questions to expect

- **"What if Koko can move on to the next pile within the same hour?"** Then piles don't matter, only the total: the answer is `ceil(sum / h)`. No binary search needed. Pointing this out shows you understand why the original needs one.
- **"Can you tighten the bounds?"** Low can start at `ceil(sum / h)`, because at speed `k` she eats at most `k` bananas an hour. That saves a few iterations out of about 30. Mention it, but don't over-engineer.
- **"The piles change over time, and you're asked again and again."** Each query is O(n log M). If only a few piles change, you could keep piles grouped by size and compute `hoursAt` faster, but usually recomputing is fine. Ask about the query rate first.
- **"How does this relate to capacity planning?"** It's the same shape: the minimum number of workers so that a queue drains before a deadline. You'd run a simulation as the check and binary search the worker count, because more workers never makes things slower (as long as that's true, which shared locks can break).
- **"What if the check isn't monotonic?"** Then binary search gives wrong answers silently. You'd need to search everything, or find a different structure. Always justify monotonicity out loud before you write the loop.
