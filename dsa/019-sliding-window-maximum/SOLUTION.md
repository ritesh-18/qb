# 019 · Sliding Window Maximum: Solution and analysis

## Why interviewers ask this

- **It introduces the monotonic deque.** A deque (double-ended queue) lets you add and remove at both ends. Keeping its values in decreasing order means the front is always the window's max. This structure is the key to a whole family of problems, and many candidates have never seen it.
- **It tests amortised analysis.** The inner `while` loop looks like it could make the solution O(n·k). Explaining why it's O(n) in total ("each index is pushed once and popped at most once") is exactly the reasoning interviewers want to hear.
- **It has real uses.** Rolling maximums and minimums are everywhere: a "max latency over the last 5 minutes" metric in monitoring dashboards, the highest price in the last N trades, peak detection in sensor data. Streaming systems compute these over windows without storing every value.

**At SDE-2 level, they expect you to:** mention the O(n·k) brute force and the O(n log k) heap or balanced-tree approach, then write the O(n) deque solution, and explain the amortised bound.

## The key idea

When a new value `x` arrives, every older value **smaller than or equal to `x`** can never be the max again: `x` is larger and will stay in the window longer. So throw those away. What's left in the deque is decreasing from front to back.

```text
 nums = [1, 3, -1, -3, 5, 3, 6, 7], k = 3      (deque shows values; it stores indices)

 i=0  x=1    deque [1]
 i=1  x=3    pop 1 (≤ 3)          → [3]
 i=2  x=-1                        → [3, -1]          window [1,3,-1]   max 3
 i=3  x=-3                        → [3, -1, -3]      window [3,-1,-3]  max 3
 i=4  x=5    pop -3, -1, 3        → [5]              (3's index 1 also expired)  max 5
 i=5  x=3                         → [5, 3]           max 5
 i=6  x=6    pop 3, 5             → [6]              max 6
 i=7  x=7    pop 6                → [7]              max 7
```

The deque stores **indices**, not values, so you can tell when the front has slid out of the window (`front <= i - k`).

## How to recognise this pattern

- "Max or min of every window of size k", or "for each element, the nearest larger element in some range".
- A sliding window where the condition depends on the **max or min inside the window** (not a sum or count).
- Dynamic programming where `dp[i]` depends on `max(dp[j])` for `j` in a sliding range (for example, Jump Game VI, Constrained Subsequence Sum).

Other problems using the same idea: Longest Continuous Subarray With Absolute Diff ≤ Limit (this L3), Shortest Subarray with Sum at Least K, Jump Game VI, Daily Temperatures (a monotonic stack, question 024).

## Approaches

**Brute force: rescan each window.** O(n·k) time, O(1) extra space.

```text
for i in 0..n-k: out.push(max(nums[i..i+k)))
```

**Better: a max-heap with lazy deletion.** Push `(value, index)`. Before reading the top, pop entries whose index has left the window. O(n log n) time (the heap can hold up to n stale entries). A balanced tree or a sorted multiset gives O(n log k).

**Also O(n): block decomposition.** Split the array into blocks of size k. Precompute the max from each block's start to every position (prefix) and from every position to the block's end (suffix). Then `max(window at i) = max(suffix[i], prefix[i + k - 1])`. It's a neat trick to mention, and it parallelises well.

**Optimal: monotonic deque.** O(n) time, O(k) space.

**How to talk through it in an interview:** "Brute force is O(nk). A heap gives O(n log n). But notice that when a bigger value arrives, smaller older values are useless forever, so I can discard them. Then the remaining values are decreasing, the front is the max, and I only need to drop the front when it leaves the window. Each index enters and leaves the deque once, so the total is O(n)."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Max per window, `k` validated, `k > n` gives `[]` | Any correct approach. |
| L2 | O(n) for n = 200,000 and k = 100,000 | Monotonic deque in an `Int32Array` with `head` and `tail` indices. No `shift()`. |
| L3 | Streaming class; longest subarray with `max − min ≤ limit` | A reusable `MonoDeque` that stores sequence numbers, expires old entries by number, and compacts its arrays so memory stays O(k). The limit problem uses two of them (max and min) and a variable window. |

### Why not `Array.prototype.shift()`?

In V8 and other engines, `shift()` on a large array moves every element down by one, which is O(n). Called once per step, the "O(n)" solution becomes O(n·k). Use a head index into a pre-sized array (L2), or a head index plus occasional compaction for an unbounded stream (L3). In Java or C++ you'd use `ArrayDeque` or `std::deque`, which are O(1) at both ends.

### Why `<=` when popping?

If an older value equals the new one, the newer one is just as large and lives longer, so the older one is useless. Using `<` also works for correctness but keeps duplicate values in the deque, which wastes space on inputs like `[5, 5, 5, ...]`.

### The streaming version

A stream has no index array to look back into, so the deque stores `(sequence number, value)` pairs. `expire(count - k)` drops the front while its sequence number is too old. The arrays grow at the tail and shrink at the head, so the class copies the live part to fresh arrays when the dead prefix gets larger than the live part. That keeps memory O(k) and the cost amortised O(1).

### The limit variant

"Longest window where `max − min ≤ limit`" is a variable-size window (like question 015). The condition needs both the current max and min, so keep two deques: decreasing for the max, increasing for the min. When the condition breaks, move `left` forward and expire entries older than `left` from both deques.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function maxSlidingWindow(nums: number[], k: number): number[] {
  checkK(k);
  if (k > nums.length) return [];
  const dq = new Int32Array(nums.length);
  let head = 0, tail = 0;
  const out: number[] = [];
  for (let i = 0; i < nums.length; i++) {
    while (tail > head && nums[dq[tail - 1]!]! <= nums[i]!) tail--;
    dq[tail++] = i;
    if (dq[head]! <= i - k) head++;
    if (i >= k - 1) out.push(nums[dq[head]!]!);
  }
  return out;
}

export function longestSubarrayWithinLimit(nums: number[], limit: number): number {
  const maxDq = new MonoDeque((older, newer) => older > newer);
  const minDq = new MonoDeque((older, newer) => older < newer);
  let left = 0, best = 0;
  for (let right = 0; right < nums.length; right++) {
    maxDq.push(right, nums[right]!);
    minDq.push(right, nums[right]!);
    while (maxDq.front()! - minDq.front()! > limit) {
      left++;
      maxDq.expire(left);
      minDq.expire(left);
    }
    best = Math.max(best, right - left + 1);
  }
  return best;
}
```

The `if (dq[head] <= i - k) head++` runs at most once per step because the window moves by exactly one, so at most one index can expire.

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `maxSlidingWindow` | O(n): each index pushed once, popped at most once | O(n) for the index buffer (O(k) live), plus the output |
| `SlidingWindowMax.push` | amortised O(1) | O(k) |
| `longestSubarrayWithinLimit` | O(n) | O(n) worst case for the deques |
| For comparison: max-heap | O(n log n) | O(n) |

## Common mistakes

1. **Storing values instead of indices.** You can't tell when the front has expired, especially with duplicates.
2. **Checking expiry before pushing the new index** with the wrong bound (`< i - k + 1` vs `<= i - k`). Write out the window `[i-k+1, i]` and derive the condition.
3. **Emitting output before the first window is full.** Output starts at `i = k - 1`.
4. **Using `shift()`**, which quietly makes the solution O(n·k).
5. **Popping from the front when the new value is larger.** Smaller values are removed from the **back**. The front only leaves by expiring.
6. **Forgetting to validate `k`.** `k = 0` would loop oddly or return garbage.
7. **In the limit variant, moving `left` but not expiring both deques**, or using `while` on only one of them.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | The well-known output `[3, 3, 5, 5, 6, 7]`. |
| k = 1, k = n, k > n, empty | Boundaries of the window size (mistake 3). |
| invalid k | `RangeError` for 0, negatives and fractions (mistake 6). |
| duplicates, all negative | Equal values and the `<=` pop rule (mistake 1). |
| L1 brute-force comparison | 500 seeded random arrays and window sizes. |
| 200,000 values with k = 100,000: random, decreasing, increasing | O(n·k) can't finish; decreasing fills the deque, increasing empties it every step. |
| medium inputs with large k | Correctness when k is large relative to n. |
| streaming README example | `push` returns the max of the last k, and of everything before k values arrive. |
| streaming invalid k | `RangeError`. |
| streaming brute-force comparison | Every push compared with the max of the last k seen. |
| 1,000,000 pushes | Amortised O(1), and old spikes expire correctly. |
| limit examples, edge cases and brute force | Two-deque logic, `limit = 0`, empty input, invalid limit, O(n) on 200,000 values (mistake 7). |

## How to test

```bash
cd practice/dsa
npm test -- 019
npx vitest 019                  # watch mode
npx vitest run 019 -t "L2"      # one level
npm run test:solution -- 019
```

## Follow-up questions to expect

- **"The window is defined by time, not count (for example, the max over the last 60 seconds)."** Store `(timestamp, value)` and expire by `timestamp < now - 60s`. The deque logic is unchanged. This is how many monitoring systems compute rolling maxima.
- **"Support both max and min, or the median."** Max and min: two deques. The median can't be done with deques; use two heaps with lazy deletion, or an order-statistic tree, for O(log k) per step (see question 076).
- **"Values are pushed from many threads or servers."** Rolling max is mergeable per time bucket: each server keeps the max per second, and a central aggregator takes the max over the last 60 buckets. Exact per-element windows across machines need ordering, which is expensive; bucketing is the usual trade-off.
- **"Why is the deque solution O(n) if there's a loop inside a loop?"** Count operations per element instead of per iteration. Each index is pushed exactly once and popped at most once (from the back, or from the front by expiry). So the total number of pops over the whole run is at most n.
- **"Can you do it with O(1) extra space?"** Not in general for arbitrary k. The block-decomposition trick uses O(n), the deque O(k). If the array can be overwritten, you can store the prefix and suffix maxima in place of the input in some variants, but that's rarely what interviewers want. Say what the trade-off is.
