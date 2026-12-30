# 027 · Next Greater Element (circular): Solution and analysis

## Why interviewers ask this

- **It checks that you've really understood the monotonic stack**, not just memorised it for one problem. The circular twist means you need a second pass, and you need to know why the second pass must not push.
- **It's a gentle step up from Daily Temperatures (024)**, so interviewers use it to see whether you can adapt a known pattern to a small change in the rules.
- **The L3 follow-up (second greater) is a recent favourite** because it can't be solved by tweaking one comparison. You need two stacks and a careful transfer between them.

Where it shows up in practice: "when will this metric next exceed today's value?" on dashboards that wrap around weekly or daily cycles, and in scheduling round-robin queues.

**At SDE-2 level, they expect you to:** solve L1 and L2 together in about 15 minutes, explain the two-lap trick and why it's still O(n), and at least describe the two-stack idea for L3.

## The key idea

Same as next greater element: a stack of indices still waiting, with decreasing values from bottom to top. A new value resolves every waiting index whose value is smaller.

For the circle, walk the indices **twice**. On the first lap, push every index. On the second lap, only resolve: the elements at the end of the array get to "see" the elements at the start.

```
 nums = [1, 2, 1]          (n = 3, k runs 0..5, i = k % 3)
 k=0 i=0 x=1   push 0                stack: [0]
 k=1 i=1 x=2   2>1: answer[0]=2      stack: [1]
 k=2 i=2 x=1   push 2                stack: [1,2]
 --- second lap: resolve only ---
 k=3 i=0 x=1   1 is not > 1          stack: [1,2]
 k=4 i=1 x=2   2>1: answer[2]=2      stack: [1]
 k=5 i=2 x=1   nothing
 left on the stack: index 1 (the maximum) → -1
 answer: [2, -1, 2]
```

Why two laps are enough: the next greater element of `i`, if it exists, is within the next `n - 1` positions, and the second lap covers every one of them for every `i`.

## How to recognise this pattern

- "Next greater", "next smaller", "previous greater", in any form.
- "Circular" or "wraps around" means: walk twice, or use `% n`.
- Other problems: 496 Next Greater Element I (with a map from value to answer), 739 / question 024 Daily Temperatures, 901 Online Stock Span, 2454 Next Greater Element IV (L3 here).

## Approaches

**1. Brute force: walk around the circle from each index.** O(n²) time, O(1) extra space.

```
for i: for d in 1..n-1: if nums[(i+d)%n] > nums[i]: answer[i] = that; break
```

**2. Concatenate the array with itself and run the linear version.** O(n) time, but O(n) extra memory for the copy. Fine to mention as a stepping stone.

**3. Optimal: two laps with `% n`.** O(n) time, O(n) space for the stack and answer.

```
for k in 0..2n-1:
  i = k % n
  while stack not empty and nums[stack.top] < nums[i]: answer[stack.pop()] = nums[i]
  if k < n: stack.push(i)
```

**How to talk through it:** "Without the circle this is the standard next-greater stack. With the circle, an element near the end might find its answer near the start, so I walk the array twice. On the second lap I only resolve, I don't push again, so every index is still pushed and popped at most once."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Correct answers with wrap-around | Any approach. |
| L2 | O(n) on 200k elements | Two laps of a monotonic stack, using `% n`. Push only on the first lap. |
| L3 | Second greater, not circular | Two stacks: `first` (waiting for one greater) and `second` (waiting for another). Move indices from `first` to `second` in a block, keeping their order. |

### How the second-greater stacks work

When value `x` arrives at index `i`:

1. Everything on `second` that is smaller than `x` has now found its **second** greater value. Pop them and record `x`.
2. Everything on `first` that is smaller than `x` has found its **first** greater value. Pop them from `first` and push them onto `second`.
3. Push `i` onto `first`.

Order matters in step 1 and 2. Step 1 must happen **before** step 2, or an index would count `x` as both its first and second greater value. In step 2, the popped block is in increasing order of value (top of a decreasing stack first), so push it back reversed. Then `second` stays decreasing from bottom to top, and step 1 can stop at the first value that is not smaller.

```
 nums = [2, 4, 0, 9, 6]
 i=0 x=2   first: [0]
 i=1 x=4   move 0 to second          first: [1]       second: [0]
 i=2 x=0                             first: [1,2]     second: [0]
 i=3 x=9   second: 2<9 → answer[0]=9
           move 2, 1 to second       first: [3]       second: [1,2]
 i=4 x=6   second: 0<6 → answer[2]=6; 4<6 → answer[1]=6
                                     first: [3,4]     second: []
 answer: [9, 6, 6, -1, -1]
```

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
for (let k = 0; k < 2 * n; k++) {
  const i = k % n;
  const x = nums[i]!;
  while (stack.length > 0 && nums[stack[stack.length - 1]!]! < x) answer[stack.pop()!] = x;
  if (k < n) stack.push(i);
}

// second greater
for (let i = 0; i < n; i++) {
  const x = nums[i]!;
  while (second.length > 0 && nums[second[second.length - 1]!]! < x) answer[second.pop()!] = x;
  while (first.length > 0 && nums[first[first.length - 1]!]! < x) moved.push(first.pop()!);
  while (moved.length > 0) second.push(moved.pop()!);
  first.push(i);
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `nextGreaterCircular` | O(n): 2n steps, each index pushed and popped once | O(n) |
| `secondGreater` | O(n): each index enters and leaves each stack at most once | O(n) |

## Common mistakes

1. **Pushing on the second lap too.** It's still correct in this version, but each index can then be pushed twice, and in variants that record indices it creates duplicates. Push only when `k < n`.
2. **Walking only once.** `[5, 4, 3]` would give `[-1, -1, -1]` instead of `[-1, 5, 5]`.
3. **Using `<=` when popping**, so equal values count as greater. `[2, 2, 2]` must give all `-1`.
4. **Using `-1` as a "not found" marker inside the algorithm** when values can be negative. Here `-1` is only the output convention, and the answer array starts filled with it. Don't compare values against `-1` to decide anything.
5. **In L3, moving from `first` to `second` before resolving `second`**, which lets one value count twice.
6. **In L3, pushing the moved block in the wrong order**, which breaks the decreasing order of `second` so step 1 stops too early.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| standard examples | The README cases. |
| wrap-around | Mistake 2. |
| empty, one element, all equal | Edge cases and mistake 3. |
| negative values | Mistake 4: `-1` is a real value here. |
| 400 random arrays vs brute force | The circular walk is the obvious, correct reference. |
| 200,000 equal or decreasing values | Both make the brute force quadratic. The decreasing case also checks that everything wraps to index 0. |
| very large values | No range assumptions. |
| second-greater example | The README walk-through. |
| two strictly greater values needed | Equal values and "only one greater" cases. |
| empty, one and two elements | Edge cases. |
| 400 random arrays vs brute force | Mistakes 5 and 6 show up quickly on random data. |
| 200,000 values | L3 must be linear. |

## How to test

```bash
cd practice/dsa
npm test -- 027
npx vitest 027                  # watch mode
npx vitest run 027 -t "L2"      # one level
npm run test:solution -- 027
```

## Follow-up questions to expect

- **"Return the index or the distance instead of the value."** Store `stack.pop()` results as `(i - j + n) % n` for the distance. The algorithm doesn't change.
- **"Generalise to the k-th greater element."** Use k stacks, moving blocks from stack 1 to 2, 2 to 3, and so on. That's O(n·k). For large k, process values in decreasing order and use an ordered set of indices: the answer is the k-th index after `i` in the set. O(n log n).
- **"Answer next-greater queries for a subset of values."** LeetCode 496: run the stack once over the big array, store the answers in a map from value to next greater value, then look up each query in O(1).
- **"The array is a ring buffer that keeps changing."** A static stack no longer works. Use a segment tree over the values: to find the next greater after `i`, search the right part of the tree for the first position with a maximum greater than `nums[i]`, then wrap to the left part. O(log n) per query and per update.
- **"Why is it still O(n) if the loop runs 2n times?"** 2n is still linear, and each index is pushed once and popped at most once, so the total inner-loop work is at most n.
