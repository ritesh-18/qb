# 048 · Find the Duplicate Number: Solution and analysis

## Why interviewers ask this

- **The constraints remove every obvious answer.** A `Set` uses O(n) space. Sorting changes the array. Two nested loops are O(n²). What's left is either binary search on the value range (O(n log n)) or Floyd's cycle detection (O(n)). The question tests whether you can see an array as a **linked list in disguise**.
- **It tests whether you understood question 047 or memorised it.** The cycle-start proof is the same. Only the "list" is different.
- **The ideas are practical.** Using array values as indices is how you find duplicates in bounded ID spaces (seat numbers, port numbers, file descriptor tables) without extra memory. Read-only inputs are common in real systems: memory-mapped files, shared buffers, data you were passed and don't own.

**At SDE-2 level, they expect you to:** list the simple approaches with their costs, reach O(n log n) binary search on your own, and at least recognise the Floyd mapping. The strongest candidates explain *why* the cycle entrance is the duplicate.

## The key idea

Treat each index `i` as a node, and `nums[i]` as its `next` pointer. Start at index 0.

```
 nums = [1, 3, 4, 2, 2]
 index:  0  1  2  3  4

 0 ──► 1 ──► 3 ──► 2 ──► 4
                   ▲     │
                   └─────┘        nums[4] = 2 and nums[3] = 2: two arrows into node 2
```

- Every value is in `1..n`, so every `next` is a valid index: the walk never ends, so it must loop.
- No value is 0, so **nothing points to index 0**. Index 0 is outside the loop, on the "tail".
- The node where the tail joins the loop has two arrows pointing into it: one from the tail, one from inside the loop. Two indices with the same value is exactly the definition of the duplicate.

So **the cycle's entrance is the duplicate value.** Run Floyd's algorithm from question 047 with `next(i) = nums[i]`.

## How to recognise this pattern

- An array of length `n + 1` (or `n`) whose values are in `1..n` (or `0..n-1`). Values can be used as indices.
- "Don't modify the array" plus "constant extra space". That rules out sorting and hashing, and points to either Floyd (read-only) or index marking (temporary writes).
- "Find the missing / duplicate / first missing positive". These are usually index tricks.

Other problems: **Linked List Cycle II** (142, question 047), **Find All Numbers Disappeared in an Array** (448), **First Missing Positive** (41), **Set Mismatch** (645).

## Approaches

**1. Brute force: compare every pair.** O(n²) time, O(1) space. Too slow for 10^6.

**2. Sort a copy, look for equal neighbours.** O(n log n) time, O(n) space (you can't sort in place).

**3. Hash set.** O(n) time, O(n) space.
```
seen = Set(); for v in nums: if v in seen return v; seen.add(v)
```

**4. Binary search on the value range.** For a guess `mid`, count values `≤ mid`. If the count is more than `mid`, the duplicate is in `1..mid` (pigeonhole). O(n log n) time, O(1) space, read-only. A great answer if you don't see Floyd.
```
lo, hi = 1, n
while lo < hi:
    mid = (lo + hi) / 2
    if count(v <= mid) > mid: hi = mid else lo = mid + 1
return lo
```

**5. Floyd's cycle detection (optimal).** O(n) time, O(1) space, read-only.

**6. Index marking (negate `nums[v]`).** O(n) time, O(1) space, but it writes to the array. Not allowed in L1/L2. It's the right tool for L3, where temporary writes are allowed.

**How to talk through it:** "A set works but uses O(n) memory, and I can't sort in place. With values in 1 to n I can binary search the value range by counting, which is O(n log n). To get O(n) I'll read the array as a linked list where i points to nums[i]: the duplicate has two incoming arrows, so it's where the cycle starts, and Floyd finds that."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Find it, read-only | Anything correct that doesn't write: set, sorted copy, binary search. |
| L2 | O(n) time, O(1) space | Floyd on `i → nums[i]`, starting from index 0. |
| L3 | Many duplicates, each at most twice, return all sorted | Floyd only finds one entrance. Use the array as its own counter, then restore it. |

**L3: why add `n` instead of negating?** The well-known LeetCode answer negates `nums[v - 1]` and records `v` when it's already negative. That outputs values in the order they were found, so you'd need to sort. Adding `n` instead lets each slot count up to 2: after one pass, slot `i` holds `original + count × n`. A second pass in index order reads off counts (so the output is already ascending) and restores the original with `((x - 1) % n) + 1`.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function findDuplicate(nums: readonly number[]): number {
  let slow = nums[0]!;
  let fast = nums[nums[0]!]!;
  while (slow !== fast) {          // phase 1: meet inside the cycle
    slow = nums[slow]!;
    fast = nums[nums[fast]!]!;
  }
  slow = 0;                        // phase 2: restart from the head (index 0)
  while (slow !== fast) {
    slow = nums[slow]!;
    fast = nums[fast]!;
  }
  return slow;                     // the cycle entrance = the duplicate
}

export function findAllDuplicates(nums: number[]): number[] {
  const n = nums.length;
  for (let i = 0; i < n; i++) {
    const v = ((nums[i]! - 1) % n) + 1;   // original value, even if slot i was already bumped
    nums[v - 1]! += n;
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    if (nums[i]! > 2 * n) out.push(i + 1);
    nums[i] = ((nums[i]! - 1) % n) + 1;   // restore
  }
  return out;
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `findDuplicate` (Floyd) | O(n) | O(1) |
| `findDuplicate` (binary search alternative) | O(n log n) | O(1) |
| `findAllDuplicates` | O(n) | O(1) besides the output |

## Common mistakes

1. **Sorting the input.** It breaks the read-only rule. The frozen arrays make it throw.
2. **Starting the walk at index 1 or at a random index.** Only index 0 is guaranteed to be outside the cycle, because no value is 0.
3. **Returning the meeting point of phase 1.** That's somewhere inside the loop, not the entrance.
4. **Using XOR or a sum formula** (`sum(nums) - n(n+1)/2`). That only works when the duplicate appears exactly twice and every other value appears once. Here the duplicate may appear many times and some values are missing.
5. **Binary search on indices instead of values.** The array isn't sorted. You binary search the *value range* and count.
6. **L3: negating without restoring**, so the caller sees a damaged array. Or reading `nums[i]` directly after earlier iterations already bumped it: always decode the original first.
7. **L3: forgetting that `n` can be 0.** `% 0` gives `NaN` in JavaScript. The loops simply don't run, which is fine, but watch for it if you restructure.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| small examples, `[1, 1]` | Basic correctness and the smallest legal input. |
| value repeated many times | Catches the sum/XOR shortcut (mistake 4). |
| frozen input | Catches in-place sorting or marking (mistakes 1, 6). |
| 400 random inputs vs pairwise check | Brute-force reference, with 2 to 5 copies of the duplicate. |
| duplicate is the max or min value | Boundaries of the value range (helps catch binary-search off-by-ones). |
| 1,000,000 values, one pair | O(n²) can't finish. |
| 1,000,000 values, half duplicates | A very short cycle with a long tail, and vice versa. |
| L3 examples and empty cases | Ascending order and `n = 0`. |
| restores the input | The array must look untouched afterwards. |
| random vs Map count | Brute-force reference for L3. |
| 1,000,000 values for L3 | Linear time. |

## How to test

```bash
cd practice/dsa
npm test -- 048
npx vitest 048                  # watch mode
npx vitest run 048 -t "L2"      # one level
npm run test:solution -- 048
```

## Follow-up questions to expect

- **"Prove there must be a duplicate."** Pigeonhole: `n + 1` values into `n` possible values means at least two share a value.
- **"Prove the cycle entrance is the duplicate."** Index 0 has no incoming arrow, so it's on the tail, not the loop. The node where the tail joins the loop has an arrow from the tail and one from the loop. Two indices with the same value means that value is duplicated.
- **"What if there could be several different duplicated values?"** Floyd then finds *one* of them (the entrance of the loop reachable from 0), not necessarily any particular one. If you need all of them, use the L3 marking approach, or a bitset if you can't write to the input.
- **"What if the array is too big for memory and lives in a file?"** Binary search on the value range works well: each step is one sequential pass that counts values `≤ mid`, about 30 passes for 32-bit values, with O(1) memory. Floyd needs random access, which is slow on disk.
- **"Which would you use in production?"** Usually a hash set or a bitset: clear and fast, and memory is cheap. O(1)-space tricks matter in embedded code, in kernels, or when the data is too large to copy. Say that trade-off out loud: interviewers like to hear that you know the clever version isn't always the right one.
