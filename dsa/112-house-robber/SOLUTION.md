# 112 · House Robber: Solution and analysis

## Why interviewers ask this

- **It's the classic "take it or leave it" DP.** At every house you make one decision: rob it (and skip the previous one) or skip it. That pick-or-skip choice is the core of knapsack problems, job scheduling and many more. Interviewers use House Robber to see if you can state the choice clearly and turn it into a recurrence.
- **Greedy looks tempting and is wrong.** "Take every other house" or "always take the biggest" both fail on simple inputs like `[2, 1, 1, 2]` (answer 4, from houses 0 and 3). Spotting this and explaining why you need DP is part of the signal.
- **The follow-ups test depth.** Interviewers often ask "which houses?" (path reconstruction, L3), "the street is a circle" (question 113), or "the houses form a tree". Each one reuses the same idea with a twist.

**At SDE-2 level, they expect you to:** reach the O(n) time, O(1) space solution quickly, prove it with a short argument, and reconstruct the chosen houses when asked. Reconstructing the answer is the part many candidates fumble.

## The key idea

Let `best(i)` be the best total from the first `i` houses. For house `i - 1` there are two options:

```
skip it:  best(i - 1)
rob it:   best(i - 2) + nums[i - 1]      (house i - 2 must be skipped)

best(i) = max(best(i - 1), best(i - 2) + nums[i - 1])
best(0) = 0, best(1) = nums[0]
```

Worked example for `[2, 7, 9, 3, 1]`:

```
 i        : 0   1   2   3   4   5
 house    :     2   7   9   3   1
 best(i)  : 0   2   7  11  11  12
                    │   │       └ max(11, 11 + 1)
                    │   └ max(7, 2 + 9)
                    └ max(2, 0 + 7)
```

Each value needs only the two before it, so two variables are enough.

## How to recognise this pattern

- A row of items, and a rule that forbids choosing neighbours (or items within some distance).
- You want a maximum or minimum total, and the choice at one item limits only the next few.
- The greedy choice fails on a small counter-example.

Same pattern: **Delete and Earn** (turns into House Robber over values), **Maximum Sum of Non-Adjacent Elements**, **Paint Fence**, **Weighted Job Scheduling** (the same "take or skip" with a binary search to find the previous compatible job).

## Approaches

**1. Try every subset: O(2^n · n).** Enumerate subsets, discard those with neighbours, take the best sum. Useful only as a test reference (the tests use it for `n ≤ 14`).

**2. Recursion with memo: O(n) time, O(n) space.**

```ts
f(i) = i < 0 ? 0 : max(f(i - 1), f(i - 2) + nums[i])
```

Clean, but the recursion depth is `n`, which overflows Node's stack around tens of thousands of frames.

**3. Bottom-up table: O(n) time, O(n) space.** `best[0..n]` filled left to right. Keep this version when you need to reconstruct the plan (L3).

**4. Two variables: O(n) time, O(1) space.** The answer to L1 and L2.

Interview narrative: "At each house I either rob it or skip it. If I rob it I can't have robbed the previous one. So the best up to here is the larger of the two. That's a recurrence on the previous two values, so I'll keep two variables."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | The best total | The take-or-skip recurrence. |
| L2 | 300,000 houses, O(1) space | Roll the table into two variables, `skip` and `take`. |
| L3 | Which houses | Keep the full table, then walk back: if `best[i] === best[i - 1]`, house `i - 1` wasn't needed; otherwise it was robbed and we jump back two. |

### Why does the walk-back work?

`best[i]` is either `best[i - 1]` (skip) or `best[i - 2] + nums[i - 1]` (rob). If it equals `best[i - 1]`, skipping house `i - 1` already achieves the optimum, so a best plan exists without it. Otherwise robbing it was necessary. Each step keeps the invariant "the houses chosen so far plus the best plan for the first `i` houses equals the total". This is the general method for reconstructing any DP answer: store the table, then retrace the choice that produced each value.

### Why O(1) space conflicts with L3

With only two variables, you've forgotten how you got there. Reconstruction needs the table (O(n)) or a parent array. In an interview, say this trade-off out loud.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function rob(nums: number[]): number {
  let skip = 0;   // best total ending before the previous house
  let take = 0;   // best total so far
  for (const x of nums) {
    const next = Math.max(take, skip + x);
    skip = take;
    take = next;
  }
  return take;
}

// L3: reconstruct from the table
let i = n;
while (i >= 1) {
  if (best[i] === best[i - 1]) i -= 1;          // skipped
  else { houses.push(i - 1); i -= 2; }          // robbed
}
houses.reverse();
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `rob` | O(n) | O(1) |
| `robWithPlan` | O(n) | O(n) for the table and the result |

## Common mistakes

1. **Greedy picks.** "All even indices or all odd indices, whichever is bigger" fails on `[2, 1, 1, 2]`: the best plan uses houses 0 and 3.
2. **Wrong base cases.** Setting `best(1) = max(nums[0], nums[1])` but forgetting the empty and one-house streets leads to an index error or `undefined`.
3. **Updating the two variables in the wrong order.** Writing `skip = take; take = Math.max(take, skip + x)` uses the new `skip`. Compute `next` first.
4. **Deep recursion.** A memoised recursive solution crashes with "Maximum call stack size exceeded" for large `n`.
5. **Reconstruction that doesn't skip the neighbour.** After choosing house `i - 1` you must jump to `i - 2`, or you may pick two adjacent houses.
6. **Returning the plan in reverse order.** Walking back produces indices from right to left. Reverse before returning.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| small examples incl. `[2, 1, 1, 2]` | The recurrence, and that greedy fails (mistake 1). |
| empty, one, two houses, all zeros | Base cases (mistake 2). |
| all-equal houses | Odd and even lengths. |
| rejects negative amounts | Validation with `RangeError`. |
| matches brute force on random streets | Seeded comparison against a subset enumeration. |
| large values | No accidental integer tricks that break above 2^31. |
| 300,000 houses | Only a linear solution passes. |
| plan for known examples, random streets | Plans are valid, optimal, sorted, and sum to `total`. |

## How to test

```bash
cd practice/dsa
npm test -- 112
npx vitest 112                  # watch mode
npx vitest run 112 -t "L2"      # one level
npm run test:solution -- 112
```

## Follow-up questions to expect

- **"The houses are in a circle."** The first and last house are now neighbours. Run the linear solution twice, once without the first house and once without the last, and take the larger. That's question 113.
- **"The houses form a binary tree; you can't rob a parent and its child."** For each node return a pair: best if you rob it, best if you don't. Combine children bottom-up. Question 113's L3 covers it.
- **"You must leave at least `k` houses between robberies."** `best(i) = max(best(i - 1), best(i - k - 1) + nums[i - 1])`. Keep a sliding window of the last `k + 1` values.
- **"Values can be negative."** Then you never want to rob a negative house, and the recurrence already handles it because skipping is always allowed. The reference rejects negatives only to keep the problem as stated.
- **"Delete and Earn: picking value `v` deletes all `v - 1` and `v + 1`."** Bucket the sums by value (`sum[v] = v * count(v)`), and run House Robber over the buckets.
- **"Where does this pattern show up in real systems?"** Scheduling with cooldowns: choosing which batch jobs to run when adjacent time slots conflict, or picking ad slots that can't be back to back. Weighted interval scheduling is the general form.
