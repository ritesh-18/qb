# 039 · Capacity To Ship Packages Within D Days: Solution and analysis

## Why interviewers ask this

- **It's binary search on the answer, with a greedy check.** Question 033 introduced the pattern. This one adds an ordering constraint (packages ship in sequence), so the check is a greedy simulation instead of a formula. Interviewers like it because it tests both ideas and how they fit together.
- **It's a real logistics and capacity-planning shape.** "What's the smallest truck, batch size, or worker throughput that finishes the queue by the deadline?" comes up in delivery planning (Amazon, Flipkart, Swiggy), batch job sizing, and choosing a Kafka consumer's batch size. The order constraint models FIFO queues, where you can't reorder messages.
- **It checks whether you can prove a greedy step is correct.** "Load as much as fits each day" is optimal for a fixed capacity. Being able to say why is an SDE-2 signal.

**At SDE-2 level, they expect you to:** recognise the pattern quickly (especially after seeing 033), set the bounds correctly (`max(weights)` and `sum(weights)`), write the greedy check, and explain why both the monotonicity and the greedy are valid.

## The key idea

For a fixed capacity `c`, loading greedily gives the fewest possible days. And a bigger `c` never needs more days. So "can we finish within `days` at capacity `c`?" is a monotonic yes/no question, and we binary search for the first "yes".

```
 weights = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], days = 5

 capacity:     10   ...   14     15     16   ...   55
 days needed:   7          6      5      5          1
 ok?           no         no    YES    yes        yes
                                 ^ answer
 greedy at 15: [1 2 3 4 5] [6 7] [8] [9] [10]  → 5 days
```

Bounds:

- **Low = the heaviest package.** Any smaller capacity can't carry it at all.
- **High = the total weight.** Everything ships on day one.

## How to recognise this pattern

- "Minimum capacity / speed / size such that the job finishes within a limit".
- A check that's easy for a fixed candidate (a greedy pass), plus monotonicity (bigger is never worse).
- Contiguous groups that can't be reordered: "in order", "subarrays", "consecutive".

Other problems that use it: 033 (Koko eating bananas), 040 (split array largest sum, which is this exact problem with "exactly k groups"), and "Minimize Max Distance to Gas Station".

## Approaches

**1. Try every capacity from `max(weights)` upwards: O(n · (sum − max)).** Correct, very slow when days are few.

**2. Dynamic programming over (package, day): O(n² · days).** Finds the best split directly. Far too slow for 50,000 packages, but worth mentioning: it's what you'd need if the check weren't greedy-friendly.

**3. Binary search on capacity with a greedy check: O(n · log(sum − max)).** About 30 to 40 greedy passes. In an interview: "If capacity c works, any bigger capacity works, so I can binary search c between the heaviest package and the total. For a given c, loading as much as fits each day uses the fewest days, so the check is one linear pass."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | The least capacity | Lower-bound binary search over `[max, sum]` with a greedy `daysNeeded` check. |
| L2 | Large input | Same algorithm. Starting `lo` at `max` (not 1) also removes the "package heavier than capacity" case from the check. |
| L3 | The loading plan | Run the search, then one more greedy pass at that capacity, recording the groups. |

### Why greedy loading is optimal for a fixed capacity

Suppose some plan ships the first day's packages `1..a`, and greedy ships `1..g` with `g >= a` (greedy takes as many as fit). Greedy's remaining packages are a suffix of the other plan's remaining packages, so greedy can't need more days for the rest. Repeat the argument day by day. This "greedy stays ahead" argument is short enough to say out loud.

### Why the L3 plan may use fewer days

At the minimum capacity, greedy might finish in fewer days than allowed (for example `[1, 2, 3]` with 10 days needs capacity 3, and greedy uses 2 days). The problem says "within `days`", so that's correct. If the warehouse insisted on using **exactly** `days` days, you'd split groups further, which is what question 040's L3 does.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function daysNeeded(weights: number[], capacity: number): number {
  let days = 1, load = 0;
  for (const w of weights) {
    if (load + w > capacity) { days++; load = 0; }   // start a new day
    load += w;
  }
  return days;
}

export function shipWithinDays(weights: number[], days: number): number {
  validate(weights, days);
  let lo = 0, hi = 0;
  for (const w of weights) { if (w > lo) lo = w; hi += w; }   // lo = max, hi = sum
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (daysNeeded(weights, mid) <= days) hi = mid; else lo = mid + 1;
  }
  return lo;
}
```

`daysNeeded` assumes every package fits (`capacity >= max`), which is guaranteed because the search never goes below `max`. That's why the bounds matter: with `lo = 1`, the check would need an extra "this package can never fit" branch.

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `shipWithinDays` | O(n · log(sum − max)) | O(1) |
| `shipSchedule` | O(n · log(sum − max)) + O(n) | O(n) for the plan |

With 100,000 packages of up to 10^6, the sum is up to 10^11, so about 37 iterations.

## Common mistakes

1. **Starting `lo` at 1 without handling heavy packages.** The greedy check then counts a 10-ton package as fitting on an empty 5-ton ship.
2. **Starting `lo` at `ceil(sum / days)` and forgetting `max`.** The real lower bound is the bigger of the two.
3. **Sorting the weights.** The order is fixed. Sorting gives a different (wrong) problem.
4. **Counting days from 0** in the greedy pass, or forgetting to count the last day.
5. **Searching for `daysNeeded === days`.** Many capacities give fewer days than allowed. You want the smallest capacity with `daysNeeded <= days`.
6. **Overflow of the sum** in 32-bit languages. 100,000 × 10^6 is 10^11.
7. **Treating `days > n` as an error.** The ship can stay idle. The answer is simply `max(weights)`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | Baseline correctness. |
| one day, many days | The two ends of the search range. |
| single package, all equal | Simple shapes where the greedy boundary is easy to see. |
| invalid input | `RangeError` for empty weights and days below 1. |
| 300 random cases vs brute force | Compares with trying every capacity. |
| `days = 1` on 50,000 packages | The worst case for a linear search over capacities. |
| exact boundary for several deadlines | `cap` works and `cap − 1` doesn't. |
| large weights | Sums up to 10^11 stay exact. |
| one huge package | The lower bound must be the heaviest package. |
| L3 example plans | The exact greedy grouping. |
| fewer days than allowed | Greedy may finish early, and that's correct. |
| valid plans on random cases | Same packages in order, at most `days` groups, none empty, heaviest day equals the minimum capacity. |
| 100,000-package plan | Performance of the full pipeline. |

## How to test

```bash
cd practice/dsa
npm test -- 039
npx vitest 039                  # watch mode
npx vitest run 039 -t "L2"      # one level
npm run test:solution -- 039
```

## Follow-up questions to expect

- **"What if packages can be reordered?"** Then it becomes bin packing, which is NP-hard (no known fast exact algorithm). You'd use heuristics like first-fit decreasing. This is a good moment to show you know where the easy problem ends.
- **"What if there are several ships per day?"** With s ships per day and order preserved, it's the same check with `days × s` total loads. If ships can take packages out of order, it's bin packing again.
- **"Each day has a different capacity limit or cost."** The greedy check changes to use that day's limit, and monotonicity still holds if a bigger base capacity never hurts. If costs vary, you may need DP instead.
- **"How would you run this for thousands of warehouses?"** Each warehouse is independent, so run them in parallel (a job per warehouse in a queue). Each run is O(n log sum) and needs only the weights list.
- **"Packages keep arriving during the day."** That's an online problem: decide each time whether to sail now or wait. Binary search doesn't apply directly; you'd use a policy such as "sail when full or when the oldest package has waited T hours", tuned by simulation.
