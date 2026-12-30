# 084 · Subsets II (with duplicates): Solution and analysis

## Why interviewers ask this

- **It's the duplicate-skipping rule, in its purest form.** Sort, then "at the same depth, don't start with the same value twice". The same line of code appears in Combination Sum II (085), Permutations II (083 L3) and 3Sum (012). Interviewers use this problem to see whether you understand the rule or just remember it.
- **It separates "correct" from "efficient".** Generating every subset and putting them in a Set works for small inputs. Interviewers then ask "what if there are 60 elements, but only 3 distinct values?" and want you to see that the Set approach is still 2^60.
- **Real world:** listing distinct shopping baskets from an order history with repeated items, choosing distinct bundles from inventory with several identical units, and generating distinct test inputs where some parameters repeat.

**At SDE-2 level, they expect you to:** reuse your Subsets code, add sorting and one `continue` line, explain why that line is correct with a small tree drawing, and state that the work is proportional to the number of distinct subsets.

## The key idea

After sorting, equal values sit together. Look at the "every node is a subset" tree from question 081 for `[1, 2, 2']`:

```
[] ─┬─ [1] ─┬─ [1,2] ── [1,2,2']
    │       └─ [1,2']            ✘ same as [1,2]
    ├─ [2] ─── [2,2']
    └─ [2']                      ✘ same as [2]
```

Both duplicates happen when, **within one loop** (one depth, one parent), we try `2'` after already trying `2`. Everything `2'` could lead to, `2` already led to (plus more, since `2` can still pick `2'` deeper down). So the rule is:

> In the loop `for i from start`, skip `i` if `i > start` and `sorted[i] === sorted[i − 1]`.

Note the `i > start`. The first element of each loop is always allowed, which is how `[2, 2']` still appears: at depth 2, the loop starts at `2'`, so it isn't skipped.

### Another way to see it: choose a count per value

Group equal values: `{1: 1 copy, 2: 2 copies}`. A distinct subset is just a choice of how many copies of each value to take: 0 or 1 ones, and 0, 1 or 2 twos, giving `2 × 3 = 6` subsets. That's where the `∏(count + 1)` formula comes from, and it's a valid second solution (recurse over distinct values, loop over counts).

## How to recognise this pattern

- "All subsets / combinations", and "the input may contain duplicates" plus "the answer must not contain duplicate subsets".
- Any backtracking where two equal choices at the same step lead to identical subtrees.

Other problems that use it: Combination Sum II (085), Permutations II (083, L3), 3Sum (012, skipping equal anchors), and 4Sum.

## Approaches

**1. All 2^n index subsets, sort each, dedupe with a Set of strings.** O(n · 2^n) time and lots of memory. Correct, and it's the brute force in the test file, but it ignores the structure.

```
for mask in 0..2^n-1: s = sorted(pick(mask)); set.add(key(s))
```

**2. Sort plus skip (the solution).** O(n · S) where S is the number of distinct subsets.

```
sort nums
go(start):
    record copy of cur
    for i in start..n-1:
        if i > start and nums[i] == nums[i-1]: continue
        cur.push(nums[i]); go(i+1); cur.pop()
```

**3. Count map.** Build `[(value, count)]`, then recurse over distinct values; for each one, take 0..count copies. Also O(n · S), and arguably the clearest explanation of why the answer has `∏(c + 1)` entries.

**How to talk through it:** "I'll start from plain subsets. Duplicates appear only when two equal values are tried at the same position, so I'll sort and skip the repeats in each loop. The cost then depends on the number of distinct subsets, which is the product of (count + 1)."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Distinct subsets, each sorted | Sort a copy, then the skip rule. Sorting also makes each subset come out sorted. |
| L2 | Time proportional to the answer | Same code. The point is to *not* fall back to "generate all and dedupe". |
| L3 | Exactly size k | Record only at size k. Prune with `n − i < k − cur.length`. |

### Why sort a copy?

The caller may use their array after the call. Sorting in place is a side effect they didn't ask for. One test checks that the input is unchanged. In an interview, saying "I'll sort a copy so I don't mutate the input" costs one line and shows care.

### The L3 prune

If we still need `k − cur.length` more elements but only `n − i` remain, no branch from here or later in this loop can finish. Since `n − i` shrinks as `i` grows, we can `break`, not just `continue`.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
const sorted = [...nums].sort((a, b) => a - b);     // a copy: don't mutate the input
const go = (start: number): void => {
  out.push([...cur]);
  for (let i = start; i < sorted.length; i++) {
    if (i > start && sorted[i] === sorted[i - 1]) continue;   // same value, same depth
    cur.push(sorted[i]!);
    go(i + 1);
    cur.pop();
  }
};

// L3
for (let i = start; i < n; i++) {
  if (n - i < k - cur.length) break;                 // not enough left
  if (i > start && sorted[i] === sorted[i - 1]) continue;
  ...
}
```

## Complexity

Let S be the number of distinct subsets, `∏(count + 1)`.

| Function | Time | Space |
| --- | --- | --- |
| `subsetsWithDup` | O(n log n + n · S). Each node's loop may also step over skipped duplicates, which is at most O(n) per node. | O(n) besides the output |
| `subsetsWithDupOfSize` | O(n log n + n · S_k), where S_k is the number of distinct size-k subsets | O(k) besides the output |

## Common mistakes

1. **Forgetting to sort.** Then equal values aren't adjacent and `sorted[i] === sorted[i-1]` misses duplicates.
2. **Writing `i > 0` instead of `i > start`.** That skips `[2, 2]` entirely, because the second `2` is always compared with the first one even at a deeper level.
3. **`break` instead of `continue` on a duplicate.** A larger value later in the loop is still a valid choice.
4. **Deduping with a Set of strings.** Fine for 10 elements; hopeless for 60 elements with 3 values (L2 test).
5. **Sorting the input in place.** It changes the caller's data.
6. **Returning `[]` instead of `[[]]` for empty input** (or for `k = 0` in L3).
7. **In L3, recording at size k and still recursing deeper.** You must `return` after recording.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| `[1, 2, 2]` → 6 subsets | The classic example. |
| unsorted, negatives, each subset sorted | Sorting a copy and the output format. |
| empty, single, all equal | Edge cases, including mistake 6. |
| random vs brute force with many duplicates | Correctness and no repeated subsets (mistakes 1 to 3). |
| distinct input → 2^n | Behaves like plain subsets. |
| 60 numbers, 3 values → 9,261 fast | Catches mistake 4. |
| 1,000 copies → 1,001 subsets | Deep recursion and the skip rule on a single value. |
| count = ∏(c + 1) | The formula from the key idea, on random groupings. |
| input unchanged | Catches mistake 5. |
| L3 examples, `k = 0`, `k > n`, `k = n` | Edge cases for the size filter. |
| L3 random vs brute force | Correctness of the size filter with duplicates. |
| bad `k` → `RangeError` | Input contract. |
| size 3 from 200 numbers | The prune and the skip together stay fast. |

## How to test

```bash
cd practice/dsa
npm test -- 084
npx vitest 084                  # watch mode
npx vitest run 084 -t "L2"      # one level
npm run test:solution -- 084
```

## Follow-up questions to expect

- **"Can you do it iteratively?"** Yes. Sort, then build the list like the cascading approach in 081. For a value that repeats the previous one, only extend the subsets that were **added in the previous step**, not all of them. Track where the previous step started.
- **"Only return the number of distinct subsets."** Don't enumerate. Count each value's occurrences and multiply `(count + 1)`. O(n) with a hash map. If the answer is huge, use `BigInt` or a modulus.
- **"Distinct subsets with a given sum."** Same skip rule plus a sum check, and with positive numbers you can `break` once the sum is exceeded. That's Combination Sum II, question 085.
- **"The values are objects, not numbers."** You need a consistent order (a comparator) and an equality test. If objects can't be ordered, group them by a canonical key (for example a stable JSON string or an ID) and use the count-map approach.
- **"Why is `[2, 2]` still produced, if we skip the second 2?"** Because the skip only applies to *siblings* in one loop (`i > start`). At the deeper level, the second `2` is the first element of its loop, so it's allowed.
