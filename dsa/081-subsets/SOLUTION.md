# 081 · Subsets: Solution and analysis

## Why interviewers ask this

- **It's the "hello world" of backtracking.** Backtracking means building an answer one choice at a time, and undoing the last choice (the "backtrack") to try the next one. Subsets is the smallest problem where you need the full pattern: a working array, a recursive call, and an undo step. If you can write this cleanly, Combination Sum, Permutations and N-Queens are small changes.
- **It checks whether you can reason about output size.** There are `2^n` subsets, so no algorithm can be faster than O(n · 2^n). Interviewers want you to say that out loud instead of hunting for a trick.
- **It shows up in real work.** Feature-flag combinations to test, "which of these discounts can be combined", generating test cases, and brute-forcing small search spaces before optimising.

**At SDE-2 level, they expect you to:** write L1 bug-free in under 10 minutes, explain both the "include or skip" tree and the bitmask view, state the complexity without being asked, and handle a follow-up such as a lazy version (L2) or a filter like a target sum (L3).

## The key idea

Every element faces one decision: **in or out**. Drawing those decisions as a tree gives every subset as a leaf:

```
                      []
            take 1 /      \ skip 1
               [1]           []
          /       \        /     \
       [1,2]      [1]    [2]      []        decide 2
       /  \      /  \    / \     /  \
  [1,2,3][1,2][1,3][1] [2,3][2] [3]  []     decide 3  → 8 leaves = 2^3
```

The code used in the solution is a slightly different tree that is just as common: **every node is a subset**, and from a node you may add any element whose index is larger than the last one you added. Using "larger index only" is what stops `[1,2]` and `[2,1]` both appearing.

```
[] ─┬─ [1] ─┬─ [1,2] ── [1,2,3]
    │       └─ [1,3]
    ├─ [2] ─── [2,3]
    └─ [3]
```

The third view is **bitmasks**: count from `0` to `2^n − 1`, and bit `j` of the counter says whether `nums[j]` is in. It's the easiest to get right, and the test file uses it as the brute-force reference.

## How to recognise this pattern

- The question says "all", "every", "list each" and the input is small (n up to about 20).
- Each item is used **at most once** and **order doesn't matter** (that's subsets or combinations; if order matters it's permutations, question 083).
- The answer size is exponential, so the expected complexity is exponential too.

Other problems built on the same tree: Subsets II (084), Combination Sum (082) and Combination Sum II (085), Letter Case Permutation, and "partition into two groups with equal sums" for small n.

## Approaches

**1. Bitmask (iterative).** O(n · 2^n) time. Easy and correct, but it can't skip branches, and it stops working once n is over about 30 (bit tricks in JS use 32-bit integers).

```
for mask in 0 .. 2^n - 1:
    out.push([nums[j] for j where bit j of mask is set])
```

**2. Cascading.** Start with `[[]]`. For each number, copy every existing subset and add the number to the copy. O(n · 2^n). Neat, but it holds everything in memory and also can't prune.

```
out = [[]]
for x in nums: out = out + [s + [x] for s in out]
```

**3. Backtracking (what you should write).** O(n · 2^n) time, O(n) extra space besides the output. It has the same cost as the others for plain subsets, but it's the only one that lets you **prune** (cut off branches early), which L3 and every harder backtracking problem need.

**How to talk through it:** "There are 2^n subsets and each can be n long, so O(n · 2^n) is the best possible. The bitmask version is the quickest to write; I'll do backtracking because it extends to pruning and to the lazy version." Then write it.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | All subsets | Backtracking with one working array `cur`; push a **copy** at every node, then undo with `pop()`. |
| L2 | Lazy generator, O(n) memory | Turn the recursion into an explicit loop with a small stack of picked indices, and `yield` instead of `push`. |
| L3 | Only subsets with sum = target, negatives allowed | Include/skip recursion with **bound pruning**: precompute the most and least the remaining elements could add. |

### L2: why a generator, and why not just recursion?

Recursive generators (`yield* go(i + 1)`) work, but every value passes up through each level of `yield*`, so each yield costs O(depth) extra. The explicit loop in the solution avoids that and makes the O(n) memory obvious: `cur` and `picked` are the only state. The pattern of "go deeper if you can, otherwise pop and move sideways" is exactly what the recursion was doing for you.

Real use: when a job would enumerate millions of combinations (for example, testing every combination of 25 feature flags), you stream them into workers instead of building one huge array.

### L3: pruning when numbers can be negative

With only positive numbers you can sort and stop once the running sum passes the target. With negatives, a later number could bring the sum back down, so that rule is wrong. The safe rule is a **bound**: from index `i` onward, the remaining numbers can change the sum by at least `minRest[i]` (the sum of the remaining negatives) and at most `maxRest[i]` (the sum of the remaining positives). If `need` is outside that range, no completion exists and we return immediately.

```
nums    = [ 4, -2,  7, -1 ]
maxRest = [11,  7,  7,  0,  0]
minRest = [-3, -3, -1, -1,  0]
```

## Solution

See [`solution/index.ts`](./solution/index.ts). The parts that matter:

```ts
// L1
const go = (start: number): void => {
  out.push([...cur]);                 // a copy, because cur keeps changing
  for (let i = start; i < nums.length; i++) {
    cur.push(nums[i]!);
    go(i + 1);
    cur.pop();                        // the "backtrack"
  }
};

// L2: same walk as an explicit loop
yield [];
let next = 0;
while (true) {
  if (next < nums.length) { cur.push(nums[next]!); picked.push(next); yield [...cur]; next++; }
  else {
    const last = picked.pop();
    if (last === undefined) return;
    cur.pop();
    next = last + 1;                  // try the element after the one we just removed
  }
}

// L3
const go = (i: number, need: number): void => {
  if (need < minRest[i]! || need > maxRest[i]!) return;   // can't reach target from here
  if (i === n) { if (need === 0) out.push([...cur]); return; }
  cur.push(nums[i]!); go(i + 1, need - nums[i]!); cur.pop();
  go(i + 1, need);
};
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `subsets` | O(n · 2^n), the size of the output | O(n) recursion depth, plus the output |
| `subsetsLazy` | O(n) per yielded subset (the copy), O(1) amortised for the walk itself | O(n) |
| `subsetsWithSum` | O(n · 2^n) worst case; pruning often cuts this a lot | O(n) plus the output |

## Common mistakes

1. **Pushing `cur` instead of a copy.** Every entry in the result ends up as the same array, which is empty at the end. Always `out.push([...cur])`.
2. **Forgetting the `pop()`.** Without undoing the choice, later branches see leftover elements.
3. **Starting the inner loop at `0` instead of `start`.** You get `[1,2]` and `[2,1]` as separate results, and the count is wrong.
4. **Forgetting the empty subset**, or returning `[]` instead of `[[]]` for empty input.
5. **Using `1 << n` for n ≥ 31.** JavaScript bit operators work on 32-bit integers, so `1 << 31` is negative and `1 << 32` is 1. That's one reason L2 uses a stack instead of a bitmask counter.
6. **Pruning with "sum > target" when negatives exist** (L3). It silently drops valid answers. The random tests with negative numbers catch this.
7. **Yielding the working array** in the generator. The caller sees it change under them.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| 8 subsets of `[1,2,3]` | The basic case. |
| empty input → `[[]]` | Catches mistake 4. |
| single negative element | Small edge case; values can be negative. |
| random inputs vs bitmask brute force | Correctness on 30 random lists of up to 10 numbers. |
| independent arrays | Catches mistake 1. |
| duplicates → `RangeError` | The input contract is enforced. |
| lazy vs brute force | The generator yields the same set. |
| first 2,000 of 40 numbers fast | Proves laziness: an eager solution can't build 2^40 subsets. |
| fresh copy | Catches mistake 7. |
| 2^18 subsets streamed | Counts every subset and checks each element appears in exactly half of them. |
| sum tests (positive, zero target, none) | Normal cases, the empty subset when target is 0, and no answer. |
| random sums with negatives | Catches mistake 6. |

## How to test

```bash
cd practice/dsa
npm test -- 081
npx vitest 081                  # watch mode
npx vitest run 081 -t "L2"      # one level
npm run test:solution -- 081
```

## Follow-up questions to expect

- **"What if the input has duplicates?"** Sort it, and at each level skip a value equal to the previous one at the same depth. That's question 084.
- **"Only subsets of size k."** Same recursion, but only record when `cur.length === k`, and stop early when there aren't enough elements left (`nums.length - i < k - cur.length`). That's the Combinations problem.
- **"n is 40 and you only need to know whether some subset hits the target."** Listing 2^40 subsets is too slow. Use **meet in the middle**: split into two halves of 20, list each half's subset sums (about a million each), sort one, and for each sum in the other look up `target − sum`. That's O(2^(n/2) · n). If values are small non-negative integers, a DP over sums (question family "subset sum") is even better.
- **"Can you do it without recursion?"** Yes: the bitmask loop, the cascading build, or the explicit-stack walk from L2. Mention that recursion depth is only n here, so stack overflow isn't a real risk.
- **"Return them in a specific order, like Gray code, where each subset differs from the last by one element."** Use `i ^ (i >> 1)` for `i` from 0 to 2^n − 1. Each step flips one bit, which is useful when changing a subset is expensive and you want to update incrementally.
