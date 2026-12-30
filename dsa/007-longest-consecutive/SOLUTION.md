# 007 · Longest Consecutive Sequence: Solution and analysis

## Why interviewers ask this

- **The "obvious" answer is sorting, and the interviewer asks for O(n).** That pushes you to think about what a hash set lets you do: check `x - 1` and `x + 1` in O(1).
- **The O(n) argument is the real test.** The solution has a `while` loop inside a `for` loop, so it *looks* O(n²). Explaining why each value is visited by the inner loop at most once (amortised analysis) is what interviewers listen for.
- **It has a classic hidden trap.** Loop over the array instead of the set, and duplicates of a run start make it quadratic. Strong candidates spot this themselves.
- **The streaming follow-up** (L3) leads into union-find or interval merging, which shows up in real systems: merging adjacent time ranges, free-block lists in allocators, or "sessions" built from events.

**At SDE-2 level, they expect you to:** start from sorting, move to the hash set with the "only start at run starts" rule, prove it's O(n), and handle the stream with either a boundary map or union-find.

## The key idea

Put all values in a set. A value `x` **starts** a run if `x - 1` is not in the set. Only from those starts, count upwards while `x + 1`, `x + 2`, ... are present.

```
nums = [100, 4, 200, 1, 3, 2]   set = {100, 4, 200, 1, 3, 2}

100: 99 absent  -> start. 101 absent. run = 1
4:   3 present  -> skip (not a start)
200: 199 absent -> start. run = 1
1:   0 absent   -> start. 2, 3, 4 present, 5 absent. run = 4
3:   skip
2:   skip
```

**Why O(n):** every value belongs to exactly one run, and only that run's start walks through it. So the inner `while` does at most n steps **in total** across the whole loop, not per iteration.

## How to recognise this pattern

- "Consecutive", "adjacent values", "runs" where the input is **unsorted** and you're asked for better than O(n log n).
- You need to ask "is the neighbouring value present?" many times: that's a hash set.
- "Only start counting at the beginning" is a general trick to avoid repeated work (it also appears in counting islands, where you only start a flood fill from unvisited cells).

Other problems that use it: **Contains Duplicate (002)**, **Number of Islands** (union-find on neighbours), **Data Stream as Disjoint Intervals**, **Missing Ranges**.

## Approaches

**1. Brute force: O(n²) or worse.** For each value, count upwards by scanning the array for `x + 1`, `x + 2`, ...

**2. Sort: O(n log n) time.** Sort, then scan, resetting the count when the gap is more than 1 and skipping equal neighbours.

```
sort nums
for i in 1..n-1:
  if nums[i] == nums[i-1]: continue
  if nums[i] == nums[i-1] + 1: cur++ else cur = 1
  best = max(best, cur)
```

**3. Hash set with run starts: O(n) time, O(n) space.** Optimal.

```
set = Set(nums)
for x in set:
  if x - 1 in set: continue
  len = 1; while x + len in set: len++
  best = max(best, len)
```

**How to talk through it:** "Sorting gives O(n log n) and is a fine first answer. To get linear time I'll put everything in a set. If I counted upwards from every value I'd redo the same run many times, so I only start from values whose predecessor is missing. Each value is then walked over once, by its run's start, so the total is O(n) even though there's a nested loop."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Correct length | Set plus run starts. |
| L2 | 200k values, many duplicates | Iterate over the **set**, not the array. |
| L3 | Return the run; stream of additions | Track `[start, length]` with a tie rule. For the stream, a boundary map: each run's two ends store its length. |

### The duplicates trap

If you write `for (const x of nums)`, and `nums` has 100,000 copies of `1` where 1 starts a run of 100,000, every copy of 1 is a "start" and walks the whole run: 10 billion steps. Iterating over the set visits each distinct value once. The L2 test is built for exactly this.

### How the boundary map works (L3 stream)

When `x` arrives, the only runs it can join are the one ending at `x - 1` and the one starting at `x + 1`. If the map stores, **at both ends of every run**, that run's length, then:

```
left  = length at x - 1  (0 if absent)   -> that run spans [x-left, x-1]
right = length at x + 1  (0 if absent)   -> that run spans [x+1, x+right]
new run = [x-left, x+right], length left + 1 + right
update the two new ends (and x itself, so duplicates are detected)
```

Interior values may keep stale lengths, but they can never be touched again: any new value next to them would already be in the map. So `add` is O(1).

Union-find is the other standard answer: union `x` with `x - 1` and `x + 1` if present, and keep the size of each set. It's more general (it works if you also need "which run is y in?") but more code.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function bestRun(nums: number[]): [number, number] | null {
  const set = new Set(nums);
  let best: [number, number] | null = null;
  for (const x of set) {                    // the set, not the array
    if (set.has(x - 1)) continue;           // not the start of a run
    let len = 1;
    while (set.has(x + len)) len++;
    if (!best || len > best[1] || (len === best[1] && x < best[0])) best = [x, len];
  }
  return best;
}

add(x: number): void {
  if (this.runLength.has(x)) return;
  const left = this.runLength.get(x - 1) ?? 0;
  const right = this.runLength.get(x + 1) ?? 0;
  const len = left + 1 + right;
  this.runLength.set(x, len);
  this.runLength.set(x - left, len);
  this.runLength.set(x + right, len);
  if (len > this.best) this.best = len;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `longestConsecutive`, `longestConsecutiveRun` | O(n) average (hash set), plus O(L) to build the returned run | O(n) |
| `ConsecutiveTracker.add` | O(1) average | O(distinct values) |
| `ConsecutiveTracker.longest` | O(1) | |

## Common mistakes

1. **Iterating over the array instead of the set**, which is quadratic with duplicates.
2. **Counting from every value**, not only run starts. That's O(n²) on one long run.
3. **Claiming the nested loop is O(n²)** and giving up on the set approach, or claiming O(n) without being able to explain why.
4. **Not skipping duplicates in the sorting approach**, so `[1, 2, 2, 3]` resets the count at the second 2.
5. **Returning 1 for an empty array.**
6. **In the stream, updating only `x`** instead of the two new ends, so the next merge reads a stale length.
7. **Not ignoring duplicate adds in the stream**, which double-counts: adding 6 twice would make `left + 1 + right` too big.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| examples, duplicates count once | The core behaviour. |
| empty and single | Edge cases (mistake 5). |
| negatives, across zero, extreme values | No assumption of a small positive range. |
| random vs brute force | 300 seeded arrays against a sort-and-scan reference. |
| shuffled 200k run | Catches counting from every value (mistake 2). |
| 100k duplicates of the run start | Catches iterating over the array (mistake 1). |
| 200k values with gaps | Many runs of length 1. |
| random wide-range values | Values near ±10^9. |
| run with tie rule | The L3 contract, plus 200 seeded checks. |
| tracker merges and duplicates | Bridging two runs, ignoring repeated adds (mistakes 6 and 7). |
| tracker vs brute after every add | 30 seeded streams of 25 numbers. |
| tracker 200k adds | `add` is O(1). |

## How to test

```bash
cd practice/dsa
npm test -- 007
npx vitest 007                  # watch mode
npx vitest run 007 -t "L2"      # one level
npm run test:solution -- 007
```

## Follow-up questions to expect

- **"Now support removals in the stream."** The boundary map can't split a run cheaply. Use an ordered structure of intervals (a balanced tree keyed by start): removing `x` splits `[a, b]` into `[a, x-1]` and `[x+1, b]`, and a multiset of lengths gives the maximum. Each operation is O(log n).
- **"The data is 10 billion numbers on many machines."** Partition by value range: each machine sorts or sets its range and reports runs that touch its boundaries; a coordinator stitches boundary runs together. Hash partitioning doesn't work because neighbours land on different machines.
- **"Values are in a small known range, like 0 to 10^6."** Use a bit array instead of a hash set: smaller and faster, and you can scan it in order.
- **"Why is a hash set O(1)?"** On average, with a good hash function. Adversarial inputs can degrade it; V8's `Set` uses hashing with randomised seeds for strings. If you need a guarantee, sorting is O(n log n) worst case.
