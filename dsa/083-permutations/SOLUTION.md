# 083 · Permutations: Solution and analysis

## Why interviewers ask this

- **It's the second core backtracking shape.** Subsets (081) and combinations pick elements and ignore order. Permutations care about order, so the loop goes over *all* unused elements, not just the ones after a start index. Knowing which shape a problem needs is half the battle in backtracking questions.
- **Next permutation is a favourite "clever in-place" question.** It needs no recursion at all, just a sharp observation about the suffix of the array. It's short, which means bugs (`>` vs `>=`, off-by-one in the reverse) are easy to spot, and interviewers use it to judge care.
- **Duplicates test whether you understand the search tree.** The "skip if the previous equal value is unused" rule is famous for being memorised without being understood. Explaining it clearly is a strong signal.
- **Real world:** generating test orderings, brute-forcing small scheduling problems (try every order of 8 jobs), anagram generation, and `std::next_permutation` in C++ is used in competitive programming and in combinatorial testing tools.

**At SDE-2 level, they expect you to:** write L1 in 10 minutes, derive next permutation from an example rather than from memory, and explain the duplicate-skipping rule with a picture.

## The key idea

**L1:** build the permutation one position at a time. At each position, try every element that isn't used yet. A boolean `used[]` array marks them.

```
                     []
         /           |           \
       [1]          [2]          [3]
      /   \        /   \        /   \
   [1,2] [1,3]  [2,1] [2,3]  [3,1] [3,2]
     |     |      |     |      |     |
  [1,2,3][1,3,2][2,1,3][2,3,1][3,1,2][3,2,1]
```

**L2:** look at the array from the right.

```
 1  5  8  4  7  6  5  3  1
          ^  └─────────────┘
       pivot  longest non-increasing suffix: already its own largest ordering
```

1. The longest non-increasing suffix can't be made bigger by itself. So the change must involve the element just before it, the **pivot** (`4`).
2. To grow as little as possible, replace the pivot with the **smallest suffix value larger than it**. Scanning from the right, that's the first value greater than `4`: the `5`. Swap: `1 5 8 5 7 6 4 3 1`.
3. The suffix is still non-increasing. Make it as small as possible by **reversing** it: `1 5 8 5 1 3 4 6 7`.
4. If there's no pivot, the whole array is the last permutation. Reversing it gives the first.

**L3:** sort first, so equal values sit next to each other. At any position, using the second `1` when the first `1` is still unused would start a subtree identical to the one the first `1` already started. The rule `sorted[i] === sorted[i-1] && !used[i-1] → skip` forces equal values to be used **left to right**, so each distinct ordering is built exactly once.

```
sorted [1a, 1b, 2]
position 0: try 1a ✔, try 1b ✘ (1a is unused, it would repeat 1a's subtree), try 2 ✔
```

## How to recognise this pattern

- "All arrangements", "all orderings", "every way to order".
- Each element is used **exactly once**, and **order matters**.
- n is small (around 10 or less), since n! grows very fast.
- "Next greater number with the same digits" or "the next arrangement" means next permutation, not backtracking.

Related problems: Permutation Sequence (k-th permutation), Next Greater Element III (next permutation of a number's digits), Letter Case Permutation, N-Queens (089, which is a permutation of columns with extra rules).

## Approaches

**L1**

1. **Insert-into-every-gap.** Build permutations of `n − 1` elements, then insert the n-th element into each gap. O(n · n!), simple, but lots of copying.
2. **Swap-based backtracking.** Swap `nums[i]` with each `nums[j]` for `j ≥ i`, recurse on `i + 1`, swap back. O(n · n!) with no `used` array. The output order isn't lexicographic.
3. **`used[]` backtracking (the solution).** O(n · n!). Clear, and it extends directly to L3.

**L2**

1. **Brute force:** generate all permutations, sort, find the current one, return the next. O(n · n!), useless beyond n = 10.
2. **Pivot, swap, reverse:** O(n) time, O(1) space.

**L3**

1. **Generate everything and dedupe with a Set.** Correct but O(n · n!) even when the answer is tiny.
2. **Sort and skip equal values (the solution).** Work is proportional to the number of distinct permutations.
3. **Count map:** keep a `Map<value, count>` and loop over distinct values instead of positions. Equally good and arguably easier to explain.

**How to talk through it:** "For L1 there are n! answers, each n long, so O(n · n!) is the floor. For next permutation, let me write out an example and look at the suffix." Then derive steps 1 to 3 on the whiteboard instead of reciting them.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | All permutations | `used[]` plus a working array; copy at the leaves. |
| L2 | Next permutation in place | Pivot, swap with the rightmost larger value, reverse the suffix. No recursion. |
| L3 | Duplicates in the input | Sort, then skip a value equal to an unused previous one. |

### Why `>=` and `<=` matter in L2

The pivot scan is `while nums[i] >= nums[i+1]` and the successor scan is `while nums[j] <= nums[i]`. Using strict comparisons breaks on duplicates: for `[1, 5, 1]`, the pivot is index 0, and the successor must be `5`, not the trailing `1`. The random tests with duplicates catch this.

### Why `!used[i-1]` and not `used[i-1]`?

Both versions produce correct, duplicate-free output. With `!used[i-1]`, branches are cut at the top of the tree. With `used[i-1]`, the forced order is reversed (later copy first), and many branches go deep before they fail, so it's much slower. Use `!used[i-1]` and be ready to explain it.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// L2
export function nextPermutation(nums: number[]): void {
  let i = nums.length - 2;
  while (i >= 0 && nums[i]! >= nums[i + 1]!) i--;      // find the pivot
  if (i >= 0) {
    let j = nums.length - 1;
    while (nums[j]! <= nums[i]!) j--;                   // smallest larger value in the suffix
    [nums[i], nums[j]] = [nums[j]!, nums[i]!];
  }
  reverse(nums, i + 1, nums.length - 1);                // suffix: descending → ascending
}

// L3
for (let i = 0; i < sorted.length; i++) {
  if (used[i]) continue;
  if (i > 0 && sorted[i] === sorted[i - 1] && !used[i - 1]) continue;
  used[i] = true; cur.push(sorted[i]!);
  go();
  cur.pop(); used[i] = false;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `permute` | O(n · n!) | O(n) besides the output |
| `nextPermutation` | O(n) worst case, O(1) amortised over a full walk | O(1) |
| `permuteUnique` | O(n · P), where P is the number of distinct permutations (plus O(n log n) sort) | O(n) besides the output |

## Common mistakes

1. **Looping from a start index in L1**, like in subsets. You get combinations, not permutations.
2. **Forgetting to reset `used[i] = false`** after the recursive call.
3. **Using `>` instead of `>=` in the pivot scan** (and `<` instead of `<=` for the successor). Breaks on duplicates.
4. **Sorting the suffix instead of reversing it.** Still correct, but O(n log n). The suffix is already in descending order, so a reverse is enough.
5. **Returning a new array from `nextPermutation`** instead of changing the given one. The test checks the same array object is modified.
6. **Deduplicating L3 with a Set of strings.** It works for small inputs and times out on `[1×7, 2×7]`.
7. **Forgetting to sort before the duplicate check in L3.** Equal values must be adjacent for `sorted[i] === sorted[i-1]` to mean anything.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| 6 permutations of `[1,2,3]` | Basic case. |
| empty and single element | `[[]]` and `[[x]]`. |
| random vs brute force | Correctness for n up to 6, including negatives. |
| 8 numbers → 40,320 distinct | Counts and distinctness at a bigger size. |
| duplicates → `RangeError` | Input contract. |
| classic next-permutation examples | Includes the long example from the key idea. |
| wrap-around and tiny inputs | Last → first, empty, one element, all equal. |
| random with duplicates vs brute force | Catches mistake 3. |
| walk through all 7! permutations | Every step increases, and it returns to the start. |
| one step on 1,000,000 elements | O(n) and in place (mistakes 4 and 5). |
| `[1,1,2]`, all equal, empty, distinct | L3 basics. |
| random vs "all orders + dedupe" | L3 correctness, no duplicates. |
| `[1×7, 2×7]` → 3,432 fast | Catches mistake 6. |

## How to test

```bash
cd practice/dsa
npm test -- 083
npx vitest 083                  # watch mode
npx vitest run 083 -t "L2"      # one level
npm run test:solution -- 083
```

## Follow-up questions to expect

- **"Return the k-th permutation of 1..n directly."** Use the factorial number system: the first element is `nums[floor((k−1) / (n−1)!)]`, remove it, and repeat with the remainder. O(n²) with an array, O(n log n) with a Fenwick tree. No need to walk k steps.
- **"Previous permutation?"** Mirror every comparison: find the first `nums[i] > nums[i+1]` from the right, swap with the rightmost value smaller than it, reverse the suffix.
- **"Generate permutations lazily, one by one."** Start from the sorted array and call `nextPermutation` repeatedly. That's O(1) extra memory and it handles duplicates for free, which is how C++'s `std::next_permutation` is used.
- **"Find the next larger number with the same digits"** (for example `1243 → 1324`). Exactly L2 on the digits, plus a check that the result still fits in 32 bits if the question asks.
- **"How many distinct permutations are there?"** `n! / (c1! · c2! · ...)` where `c` are the counts of each value. Useful for sanity-checking L3 and for estimating whether listing is even feasible.
