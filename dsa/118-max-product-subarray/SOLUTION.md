# 118 · Maximum Product Subarray: Solution and analysis

## Why interviewers ask this

- **It looks like Maximum Subarray (Kadane's algorithm) and isn't quite.** For sums, you keep the best sum ending at each position. For products, a negative number flips signs: the *worst* product so far can become the *best* after one more negative. Interviewers want to see whether you notice that you need to carry two values.
- **It's a lesson in choosing the right state.** "What do I need to remember about the prefix to make the next decision?" is the central question in DP. Here the answer is "the largest and the smallest product ending here". Getting this right in an interview shows you can design states, not just recall them.
- **Edge cases are rich:** zeros reset everything, a single negative element, an even or odd number of negatives, fractions that shrink a product. Good candidates list these before coding.
- **Real use:** compound growth over consecutive periods (daily return multipliers), and chains of probabilities or gain factors in signal processing, where you want the best consecutive window.

**At SDE-2 level, they expect you to:** write the min/max tracking solution in one pass, explain why both are needed with an example like `[-2, 3, -4]`, and recover the indices when asked.

## The key idea

For each position `i`, keep:

- `hi` = largest product of a subarray **ending at `i`**
- `lo` = smallest product of a subarray **ending at `i`**

A subarray ending at `i` either starts fresh at `i`, or extends one that ended at `i - 1`. So the candidates are `x`, `hi * x` and `lo * x`:

```
hi_new = max(x, hi * x, lo * x)
lo_new = min(x, hi * x, lo * x)
best   = max(best, hi_new)
```

Worked example, `[-2, 3, -4]`:

```
 i   x    hi              lo                best
 0   -2   -2              -2                -2
 1    3   max(3,-6,-6)=3  min(3,-6,-6)=-6    3
 2   -4   max(-4,-12,24)=24  min(-4,-12,24)=-12   24
```

At `i = 2`, the smallest value `-6` times `-4` becomes the new best. Without `lo`, you'd answer 3.

A zero makes `hi = lo = 0`, and the next element starts fresh because `x` itself is a candidate. That's how zeros "split" the array without special code.

## How to recognise this pattern

- "Best contiguous subarray" with an operation that isn't a plain sum (product, sum with sign flips, sum with one deletion).
- An operation where the worst value can turn into the best: keep both extremes.

Related problems: **Maximum Subarray** (Kadane, one value), **Maximum Sum Circular Subarray**, **Maximum Subarray Sum with One Deletion** (two states), **Longest Subarray with Positive Product** (track lengths of positive and negative runs).

## Approaches

**1. Brute force: O(n²).** For each start, multiply forward and track the best. (O(n³) if you recompute each product from scratch.)

**2. Split on zeros and count negatives: O(n).** In each zero-free segment, if the count of negatives is even, the whole segment is best; if odd, drop everything up to and including the first negative, or from the last negative onwards. Correct, but many cases to get right.

**3. Prefix and suffix products: O(n).** The answer is the maximum over all prefix products and all suffix products, resetting to 1 after each zero. Short and clever, and a good alternative to mention.

**4. Track max and min ending here: O(n), O(1).** The standard DP. It handles zeros and signs with no special cases.

How to talk through it: "With sums I'd use Kadane: the best sum ending here. With products a negative flips the order, so the smallest product ending here can become the largest at the next negative. I'll track both. At each step the candidates are the number alone, or either extreme times the number."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Correct best product | Two running values, `hi` and `lo`. Seed them with `nums[0]`, not 1, so a single negative works. |
| L2 | 200,000 elements, O(1) space | The same single pass, no arrays. Normalise `-0` to `0` at the end. |
| L3 | Return the indices | Each running value also carries the index where its run starts. When we update `best`, the run ends at `i`. |

### Why seed with `nums[0]` and not 1?

Seeding with 1 behaves as if there's an empty subarray with product 1. Then `[-5]` would return 1, which is wrong because the subarray must be non-empty.

### The `-0` trap

`-2 * 0` in JavaScript is `-0`. It prints as `0`, but `Object.is(-0, 0)` is `false`, and Vitest's `toBe` uses `Object.is`. Adding `+ 0` turns `-0` into `0`. Mentioning this shows you know your language's number model.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function maxProduct(nums: number[]): number {
  let hi = nums[0], lo = nums[0], best = nums[0];
  for (let i = 1; i < nums.length; i++) {
    const x = nums[i];
    const a = hi * x, b = lo * x;
    hi = Math.max(x, a, b);
    lo = Math.min(x, a, b);
    if (hi > best) best = hi;
  }
  return best + 0;   // -0 → 0
}

// L3: each extreme remembers where its run started
const options: [number, number][] = [[x, i], [hi * x, hiStart], [lo * x, loStart]];
// pick the largest as (hi, hiStart) and the smallest as (lo, loStart)
if (hi > best.product) best = { product: hi, start: hiStart, end: i };
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `maxProduct` | O(n) | O(1) |
| `maxProductSubarray` | O(n) | O(1) |

## Common mistakes

1. **Tracking only the maximum.** Fails on `[-2, 3, -4]` (returns 3 instead of 24).
2. **Updating `hi` before computing `lo`** with the old `hi`. Save `hi * x` and `lo * x` first, or the second line uses the new value.
3. **Seeding with 1.** Breaks `[-5]` and other all-negative single elements.
4. **Special-casing zeros by skipping them.** Then `[-2, 0, -1]` returns `-1` or `2` instead of `0`. A zero can itself be the best subarray.
5. **Assuming integers.** Fractions between 0 and 1 make products smaller, so "extend whenever positive" is wrong: `[0.5, 4]` → 4, not 2.
6. **Returning `-0`.** It compares unequal to `0` with `Object.is`.
7. **Overflow in other languages.** In Java or C++, products of 200,000 integers overflow `long` quickly. Interviewers sometimes ask how you'd handle it: use logarithms of absolute values plus a sign count, or big integers.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| `[2,3,-2,4]`, `[-2,0,-1]`, `[-2,3,-4]` | The standard cases, including mistake 1. |
| single element (negative, zero) | Seeding (mistake 3). |
| all negatives, zeros splitting segments | Sign counting and zero resets (mistake 4). |
| `[-2, 0]` | Must return `0`, not `-0` (mistake 6). |
| empty array | `RangeError`. |
| random arrays vs brute force | Seeded comparison; values −3..3 keep products exact. |
| 400-element arrays of −2..2 | Long arrays where every product is a power of two, so brute force stays exact. |
| 200,000 elements | Linear time. |
| one or two `-1`s in a run of 2s | Picks one side, or the whole array when negatives pair up. |
| fractional values | Mistake 5. |
| L3 ranges | The indices are valid and their product equals the answer, on random and large arrays. |

## How to test

```bash
cd practice/dsa
npm test -- 118
npx vitest 118                  # watch mode
npx vitest run 118 -t "L2"      # one level
npm run test:solution -- 118
```

## Follow-up questions to expect

- **"The products overflow."** Work in logarithms: the log of a product is the sum of logs, so you can run Kadane on `log|x|` within zero-free segments and handle signs separately by counting negatives. Or use `BigInt` if exact values are needed and the inputs are integers.
- **"Return the longest subarray with a positive product."** Track two lengths: the longest run ending here with positive product, and with negative product. A negative swaps them; a zero resets both.
- **"What about the maximum product of a subsequence (not contiguous)?"** Then order doesn't matter: multiply all non-zero numbers, and if the count of negatives is odd, drop the negative closest to zero. Handle the all-zero and single-negative cases.
- **"Prove the two-value state is enough."** Any subarray ending at `i` with length > 1 has product `P * x`, where `P` is a product of a subarray ending at `i - 1`. For `x >= 0`, `P * x` is largest when `P` is largest; for `x < 0`, when `P` is smallest. So knowing the max and min of `P` is enough to get the max (and min) of `P * x`.
- **"Streaming: numbers arrive one at a time."** The algorithm is already online: it keeps O(1) state and can report the best product so far after every element.
