# 085 · Combination Sum II: Solution and analysis

## Why interviewers ask this

- **It combines the two rules every backtracking question is built from.** "Use each element once" (recurse from `i + 1`) and "don't produce the same answer twice" (sort and skip equal siblings). Combination Sum (082) had only reuse; Subsets II (084) had only the skip. This one needs both plus a sum-based `break`, and interviewers watch whether you put them in the right order.
- **It's where "Set of strings" solutions get caught.** Plenty of candidates dedupe at the end. With 100 copies of `1`, that approach tries C(100, 50) selections, which never finishes. The interviewer's follow-up "what if there are many duplicates?" is aimed exactly at this.
- **Combination Sum III (L3) tests bound pruning.** The candidates are implicit (`1..maxValue`), and the best solutions reason about the minimum and maximum achievable sum, a technique used throughout search and optimisation problems.
- **Real world:** choosing invoices or transactions that add up exactly to a payment (reconciliation in finance teams), picking items from inventory with several identical units to hit an exact weight, and assembling gift cards or vouchers to reach an amount.

**At SDE-2 level, they expect you to:** write L1 cleanly in about 15 minutes, explain each of the three rules (start index, skip, break), produce sorted output naturally, and add bound pruning for L3 when asked about larger ranges.

## The key idea

Sort a copy. Then in each loop:

```
for i from start:
    if c[i] > remaining: break                    (sorted: everything after is bigger)
    if i > start and c[i] == c[i-1]: continue     (same value as the sibling before: same subtree)
    pick c[i], recurse with start = i + 1         (this element is used up)
```

Worked example, `[10, 1, 2, 7, 6, 1, 5]`, target 8, sorted `[1, 1', 2, 5, 6, 7, 10]`:

```
go(0, 8)
├─ 1  → go(1, 7)
│      ├─ 1' → go(2, 6)
│      │      ├─ 2 → go(3, 4)    5 > 4: break
│      │      ├─ 5 → go(4, 1)    6 > 1: break
│      │      └─ 6 → go(5, 0)    ✔ [1, 1, 6]
│      ├─ 2  → go(3, 5)
│      │      └─ 5 → ✔ [1, 2, 5]
│      ├─ 5  → go(4, 2)          break
│      ├─ 6  → go(5, 1)          break
│      └─ 7  → ✔ [1, 7]
├─ 1' skipped                    (same value as its sibling 1)
├─ 2  → go(3, 6)
│      └─ 6 → ✔ [2, 6]          (5 → go(4, 1) breaks)
├─ 5  → go(4, 3)                 break
...
```

Note how `1'` is allowed at depth 2 (it's the first in its loop, `i === start`) but skipped at depth 1 (it's a sibling of `1`). That's the whole trick.

**L3** uses a different prune. If you must still pick `r` numbers, all at least `v`, and at most `maxValue`, then the sum you can reach is between

```
smallest = v + (v+1) + ... + (v+r-1)
largest  = (maxValue-r+1) + ... + maxValue
```

If `need` is outside that range, return. Inside the loop, once the smallest possible sum starting at `v` exceeds `need`, `break`.

## How to recognise this pattern

- "Each number may only be used once" plus "the input may contain duplicates" plus "no duplicate combinations".
- "Find all subsets with sum X" when all numbers are positive (so you can `break` on overshoot).
- Implicit candidates like "numbers 1 to 9" with a fixed count: bound pruning.

Related problems: Subsets II (084), Combination Sum (082), 4Sum (sort and skip duplicates at each level), Partition to K Equal Sum Subsets.

## Approaches

**1. Every index subset, filter by sum, dedupe with a Set.** O(n · 2^n). It's the brute force in the tests. Hopeless with 100 ones.

**2. Backtracking with `i + 1` but no skip, dedupe at the end.** Still explores every equal-value branch separately. With 100 ones and target 50, it visits C(100, 50) leaves.

**3. Sort, skip equal siblings, break on overshoot (the solution).** Work is proportional to the number of distinct partial combinations that can still fit.

**L3 brute force:** try all `C(maxValue, k)` sets. Fine for `maxValue = 9` (at most 512 subsets), impossible for 1,000. With bound pruning, only branches that can still hit `n` are explored.

**How to talk through it:** "Three rules: start from `i + 1` because each element is used once; skip a value equal to its left sibling so I don't repeat a subtree; sort so I can break when a value is too big. Sorting also gives lexicographic output for free."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Each element once, distinct answers | Sort a copy, recurse from `i + 1`, skip equal siblings. |
| L2 | Lexicographic order, heavy duplicates | Already true if you sort and loop left to right. The skip rule is what makes 100 ones fast. |
| L3 | k distinct numbers from 1..maxValue | Loop over values directly; prune with min/max reachable sums. |

### Why does sorting give lexicographic order for free?

The loop tries smaller values first at every position, and every combination is built left to right in non-decreasing order. A depth-first search visits combinations in the same order you'd list them in a dictionary, so there's no need to sort the output.

### The order of the checks in the loop

Put `break` (too big) before `continue` (duplicate). Both are correct, but checking the size first stops the loop as early as possible. Putting the duplicate check before the `cur.push` is what matters for correctness.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
const go = (start: number, remaining: number): void => {
  if (remaining === 0) { out.push([...cur]); return; }
  for (let i = start; i < sorted.length; i++) {
    const c = sorted[i]!;
    if (c > remaining) break;                       // everything after is bigger
    if (i > start && c === sorted[i - 1]) continue; // same value, same depth
    cur.push(c);
    go(i + 1, remaining - c);                       // each element at most once
    cur.pop();
  }
};

// L3: bound pruning
const run = (a: number, r: number) => (r * (2 * a + r - 1)) / 2;   // a + (a+1) + ... (r terms)
const go = (next: number, left: number, need: number): void => {
  if (left === 0) { if (need === 0) out.push([...cur]); return; }
  if (need < run(next, left) || need > run(maxValue - left + 1, left)) return;
  for (let v = next; v <= maxValue - left + 1; v++) {
    if (run(v, left) > need) break;
    cur.push(v); go(v + 1, left - 1, need - v); cur.pop();
  }
};
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `combinationSum2` | O(n log n) sort + exponential worst case O(n · 2^n), but proportional to the number of distinct partial combinations that fit | O(n) recursion, plus the output |
| `combinationSumK` | O(k · A) for A answers in practice, because the bounds stop dead branches early; the worst case is O(C(maxValue, k)) | O(k) |

## Common mistakes

1. **Recursing from `i` instead of `i + 1`.** That allows reusing the same element, which is 082's rule, not this one.
2. **Skipping with `i > 0` instead of `i > start`.** Loses answers like `[1, 1, 6]` that need two equal values.
3. **Deduping at the end with a Set.** Correct output, hopeless time on the 100-ones test.
4. **Forgetting to sort**, which breaks both the skip rule and the `break`.
5. **`continue` instead of `break` on overshoot.** Correct, but wastes time scanning larger values.
6. **Sorting the caller's array in place.**
7. **In L3, looping `v` all the way to `maxValue`** without the bounds. Correct for 9, far too slow for 1,000.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| `[10,1,2,7,6,1,5]`, 8 and `[2,5,2,1,2]`, 5 | The classic examples. |
| empty, no answer, target 0, all equal, not enough copies | Edge cases, including "two 3s can't make 9". |
| random vs brute force | Correctness with duplicates, and no repeated answers (mistakes 1 and 2). |
| `RangeError` cases | Input contract. |
| exact lexicographic output | L2 order. |
| random order checks | Non-decreasing inside, strictly increasing list. |
| 100 ones, target 50 | Catches mistake 3. |
| 30 ones + 30 twos, target 30 | Many duplicates of two values, and first/last answers in order. |
| input unchanged | Catches mistake 6. |
| Combination Sum III examples | Classic cases including `k = 9, n = 45`. |
| impossible cases | `k` too large, a needed repeat, negative `n`. |
| random vs bitmask brute force | L3 correctness and order. |
| `k = 6` from `1..1000` summing to 30 | Catches mistake 7. |
| bad arguments → `RangeError` | Input contract. |

## How to test

```bash
cd practice/dsa
npm test -- 085
npx vitest 085                  # watch mode
npx vitest run 085 -t "L2"      # one level
npm run test:solution -- 085
```

## Follow-up questions to expect

- **"Just tell me whether any combination exists."** That's subset sum. For small targets, DP over sums in O(n · target) with a bitset (`reachable |= reachable << c`). Backtracking is the wrong tool for a yes/no question.
- **"Candidates can be negative."** You can no longer `break` on overshoot, since a later negative could bring the sum back. Use bound pruning with suffix sums of negatives and positives (see 081, L3), or meet in the middle for n around 40.
- **"Finance wants to match a payment to a set of invoices, and there are 5,000 open invoices."** Exact search is exponential. In practice you limit the set size (most payments cover 1 to 3 invoices), filter by customer and date, use a hash map for pairs and triples, and present candidates to a human. Mention that this is a real reconciliation problem and that exactness vs speed is a product decision.
- **"Count the combinations instead of listing them."** For values with multiplicities, it's a bounded-knapsack count: for each distinct value with count c, `ways'[t] = Σ_{j=0..c} ways[t − j·v]`, which a sliding window sum makes O(distinct × target).
- **"Why not memoise the backtracking?"** Memoising helps when you only need counts or yes/no. When you must list every combination, the output itself is the cost, and memoising lists of lists mostly wastes memory.
