# 002 · Contains Duplicate: Solution and analysis

## Why interviewers ask this

- **L1 is a one-liner, on purpose.** `new Set(nums).size !== nums.length` works. The interviewer wants to see whether you name the trade-off: a set uses O(n) memory, sorting uses less memory but is O(n log n) and changes the input (or needs a copy).
- **The follow-ups test the sliding-window idea.** "Duplicates within k positions" turns a global set into a set that only remembers the last k values. "Within k positions *and* within t in value" needs a smarter structure: buckets or a sorted set. That last one is a well-known hard-ish problem and separates people who memorised from people who understand.
- **It shows up in real systems.** Deduplicating events in a stream ("have I seen this message ID in the last 5 minutes?"), fraud checks ("two transactions within 30 seconds and ₹10 of each other") and alert de-duplication are all versions of L3.

**At SDE-2 level, they expect you to:** give the set solution immediately with the memory trade-off, write the k-window version without off-by-one errors, and at least explain (ideally code) the bucket approach for the value-and-index version.

## The key idea

**L1 and L2:** remember what you've seen in a hash set. A repeat is detected the moment you meet a value that's already in the set.

**L3 (index distance):** you only care about the last `k` values, so keep a set of exactly those. Add the new value, and when the set grows past `k`, remove the value that just fell out of the window.

```
nums = [1, 2, 3, 1], k = 3
i=0 window {1}
i=1 window {1,2}
i=2 window {1,2,3}
i=3 x=1 is in window -> true
```

**L3 (value distance too):** split the number line into buckets of width `w = valueDiff + 1`.

```
valueDiff = 3, so w = 4
bucket:   -1         0          1          2
values: [-4..-1]  [0..3]     [4..7]     [8..11]
```

- Two values in the **same** bucket differ by at most `w - 1 = valueDiff`. That's an instant `true`.
- So each bucket holds at most one value from the window (a second one would already have returned `true`).
- A close value could also sit in a **neighbouring** bucket, so check `b - 1` and `b + 1` with a real subtraction.

Every check is O(1), so the whole scan is O(n), whatever the window size.

## How to recognise this pattern

- "Has this been seen before?" means a hash set.
- "Within k positions" or "in the last k items" means a sliding window over the set (add the new item, evict the item that leaves).
- "Within t in value" means you need nearby values quickly: buckets of width t + 1, or a sorted structure (a balanced tree) with floor and ceiling lookups.

Other problems that use it: **Two Sum (001)**, **Longest Substring Without Repeating Characters**, **Maximum Gap** (buckets), **Sliding Window Maximum**.

## Approaches

**1. Brute force: O(n²) time, O(1) space.** Compare every pair. For L3, compare each element with the next k: O(n·k).

**2. Sort: O(n log n) time.** After sorting, duplicates are neighbours. It loses positions, so it doesn't help with L3, and it modifies the input unless you copy.

**3. Hash set: O(n) time, O(n) space.** Optimal for L1 and L2.

```
seen = {}
for x in nums:
  if x in seen: return true
  seen.add(x)
return false
```

**4. For the value-distance version:** a sorted set of the window gives O(n log k): for each `x`, find the smallest value `>= x - t` and check it's `<= x + t`. Buckets give O(n).

**How to talk through it:** "Brute force is all pairs, O(n²). Sorting gets me O(n log n) but scrambles positions, which I'll need for the follow-up. A hash set is O(n) time and O(n) space. For the k-window version I keep only the last k values in the set. For value distance I need range lookups: a TreeSet gives O(n log k), and buckets of width t + 1 make it O(n)."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Any duplicate? | Hash set, early exit. Don't sort the caller's array. |
| L2 | 200k values; first repeated value | Same set; return the value instead of `true`. Order of discovery matters, so one left-to-right pass. |
| L3 | Within k positions; within k positions and t in value | Sliding window over a set; then buckets of width t + 1 keyed by `Math.floor(x / w)`. |

### Why `Math.floor` and not `Math.trunc` or `|0`

`Math.trunc(-3 / 4)` is `-0` and `Math.trunc(3 / 4)` is `0`, so -3 and 3 would land in the same bucket even though they're 6 apart. `Math.floor` gives -1 and 0, which keeps each bucket exactly `w` wide on both sides of zero. The test `[-3, 3]` with `valueDiff = 5` catches this.

### Why `if (i >= indexDiff)` removes `nums[i - indexDiff]`

After processing index `i`, the next index `i + 1` may only be paired with indices `>= i + 1 - indexDiff`. So `nums[i - indexDiff]` must leave now. Since each bucket holds exactly one window value, deleting its bucket is safe.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function containsNearbyDuplicate(nums: number[], k: number): boolean {
  if (k <= 0) return false;
  const window = new Set<number>();
  for (let i = 0; i < nums.length; i++) {
    if (window.has(nums[i]!)) return true;
    window.add(nums[i]!);
    if (window.size > k) window.delete(nums[i - k]!);
  }
  return false;
}

export function containsNearbyAlmostDuplicate(nums: number[], indexDiff: number, valueDiff: number): boolean {
  if (indexDiff <= 0 || valueDiff < 0) return false;
  const width = valueDiff + 1;
  const bucketOf = (x: number) => Math.floor(x / width);
  const buckets = new Map<number, number>();
  for (let i = 0; i < nums.length; i++) {
    const x = nums[i]!, b = bucketOf(x);
    if (buckets.has(b)) return true;
    const left = buckets.get(b - 1);
    if (left !== undefined && x - left <= valueDiff) return true;
    const right = buckets.get(b + 1);
    if (right !== undefined && right - x <= valueDiff) return true;
    buckets.set(b, x);
    if (i >= indexDiff) buckets.delete(bucketOf(nums[i - indexDiff]!));
  }
  return false;
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `containsDuplicate`, `firstRepeated` | O(n) | O(n) |
| `containsNearbyDuplicate` | O(n) | O(min(n, k)) |
| `containsNearbyAlmostDuplicate` | O(n) | O(min(n, indexDiff)) |

## Common mistakes

1. **Sorting the input in place** to find duplicates. It works, but it silently changes the caller's data. Copy first, or use a set.
2. **Off-by-one in the window**: evicting `nums[i - k - 1]` or evicting before checking, so the window holds `k - 1` or `k + 1` values.
3. **Using `Math.trunc` or `x / w | 0` for bucket IDs**, which merges the buckets on either side of zero.
4. **Only checking the same bucket.** Values 3 and 4 with `valueDiff = 3` are in neighbouring buckets but are only 1 apart.
5. **Checking neighbouring buckets without the real distance check.** Neighbouring buckets can hold values up to `2w - 1` apart.
6. **Forgetting `valueDiff < 0` and `k <= 0`.** A negative width gives nonsense buckets.
7. **Overflow in other languages.** `nums[i] - nums[j]` with values near ±2³¹ overflows a 32-bit int. In JavaScript numbers are doubles, so values up to 2⁵³ are safe.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| finds a duplicate / all distinct | The core behaviour. |
| empty, single, all-equal | Edge cases. |
| does not modify the input | Catches in-place sorting (mistake 1). |
| 200k distinct values | O(n) requirement: all pairs would be 20 billion checks. |
| `firstRepeated` examples, random vs brute | The "earliest second occurrence" rule, checked on 300 seeded arrays. |
| `containsNearbyDuplicate` examples and random | Window boundaries (mistake 2), including `k = 0`. |
| `[-3, 3]` with `valueDiff` 6 and 5 | Floor vs truncation (mistake 3), exactly at the boundary. |
| almost-duplicate random vs brute | 400 seeded cases with small windows and value ranges. |
| 100k values, window of 50k | Checking every value in the window is O(n·k) = 5 billion steps. |

## How to test

```bash
cd practice/dsa
npm test -- 002
npx vitest 002                  # watch mode
npx vitest run 002 -t "L3"      # one level
npm run test:solution -- 002
```

## Follow-up questions to expect

- **"Memory is tight: 10 billion IDs, find if any repeat."** A **Bloom filter** answers "probably seen" with a small, fixed amount of memory and no false negatives; confirm positives with a second pass or an exact store. Or sort on disk and scan neighbours.
- **"Values are in the range 1..n and you must use O(1) extra space."** Use the array itself as a hash: for each `x`, flip the sign of `nums[|x| - 1]`; if it's already negative, `x` is a duplicate. (Mention that it modifies the input.) Floyd's cycle detection also works for "find the duplicate number".
- **"It's a stream of events, and 'nearby' means within 5 minutes."** Same sliding window, but keyed by timestamp: a map of ID to last-seen time plus a queue for expiry. Redis `SET key NX EX 300` does this across servers.
- **"Why buckets instead of a TreeSet?"** Buckets are O(n) and simple, but need integer-like values and a fixed `t`. A balanced tree (Java `TreeSet`, C++ `std::set`) is O(n log k) and works for any comparable values and changing tolerances. JavaScript has no built-in sorted set, which is another reason to prefer buckets here.
