# 082 · Combination Sum: Solution and analysis

## Why interviewers ask this

- **It's backtracking with one twist: reuse.** The only difference from Subsets (081) is that after picking candidate `i` you recurse from `i` again, not `i + 1`. Interviewers watch whether you understand *why* that one character changes the problem, and why it still doesn't produce duplicates.
- **It's a pruning question in disguise.** The naive search is correct but can waste huge amounts of time in branches that never reach the target. Sorting plus `break` is the expected first improvement. A strong candidate can also explain how to avoid dead branches entirely.
- **It links backtracking to DP.** "Now just count them" (L3, and Coin Change II, question 124) is the natural follow-up, and it tests whether you know when to stop listing and start counting.
- **Real world:** making change from coin types, building a cart that hits a free-shipping threshold, packing time slots of fixed lengths into a day, and picking ad creatives with fixed durations to fill a 30-second break.

**At SDE-2 level, they expect you to:** write L1 with sort and `break` in about 15 minutes, explain why reuse is `go(i, ...)`, state the complexity honestly (exponential, bounded by the output), and discuss when DP is the better tool.

## The key idea

Keep combinations in **non-decreasing order**. Then each multiset has exactly one way to be written, so it's generated exactly once. In code: after choosing `sorted[i]`, the next choice can be `sorted[i]` again or anything after it, but never anything before it.

```
candidates [2, 3, 6, 7], target 7

 go(0, 7)
 ├─ 2 → go(0, 5)
 │    ├─ 2 → go(0, 3)
 │    │    ├─ 2 → go(0, 1)   2 > 1: break
 │    │    └─ 3 → go(1, 0)   ✔ [2, 2, 3]
 │    └─ 3 → go(1, 2)        3 > 2: break
 ├─ 3 → go(1, 4)
 │    └─ 3 → go(1, 1)        break
 ├─ 6 → go(2, 1)             break
 └─ 7 → go(3, 0)             ✔ [7]
```

Because the candidates are sorted, the moment one candidate is larger than what's left, every later one is too, so we `break` instead of `continue`.

**L2's extra idea: know in advance whether a branch can succeed.** Build a table `canMake[i][r]`: "can the remaining amount `r` be formed using only `sorted[i..]`?". It's the same fill as unbounded knapsack:

```
canMake[n][0] = true, canMake[n][r>0] = false
canMake[i][r] = canMake[i+1][r]              (don't use sorted[i])
             or canMake[i][r - sorted[i]]    (use it, maybe again)
```

Before stepping into `(j, r − c)`, check `canMake[j][r − c]`. Now every call we make leads to at least one answer, so the search never wastes time. This is what makes the "evens plus 301" test pass: without it, the search keeps building sums from even numbers that can never fix an odd remainder.

## How to recognise this pattern

- "Find **all** combinations that sum to X" with small inputs.
- "Unlimited supply" or "you may reuse" means recurse from `i`; "each at most once" means recurse from `i + 1` (question 085).
- If the question asks "how many" or "the minimum number", it's DP, not backtracking.

Related problems: Combination Sum II (085), Coin Change (117) and Coin Change II (124), Combination Sum III (k numbers from 1 to 9), Perfect Squares.

## Approaches

**1. Try every count of every candidate.** For each candidate, try using it 0, 1, 2, ... times. Correct, and it's the brute force in the test file. It has no pruning across candidates.

**2. Backtracking with sort + break (the expected L1 answer).** Exponential in the worst case, but much better in practice.

```
sort candidates
go(start, remaining):
    if remaining == 0: record cur; return
    for i in start..n-1:
        if c[i] > remaining: break
        cur.push(c[i]); go(i, remaining - c[i]); cur.pop()
```

**3. Backtracking guided by a reachability table (L2).** O(n · target) to build the table, then time proportional to the size of the output, because no branch is a dead end.

**How to talk through it:** "The output can be exponential, so I'll aim for a search that is fast per answer. First, sorting lets me stop early. Second, if they want it bulletproof, I'll precompute which remainders are reachable from each index, so I never enter a branch that has no answer. If they only want a count, I'd skip listing and use DP."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | All combinations | Sorted candidates, recurse from `i` for reuse, `break` when too big. |
| L2 | Lexicographic order, `limit`, no dead branches | Sorting gives the order for free. The `canMake` table makes the search output-sensitive. Check `out.length < limit` in the loop to stop early. |
| L3 | Count ordered sequences | DP over the target with the target loop on the outside. Modulo, because counts explode. |

### Why does loop order decide "ordered" vs "unordered" in the DP?

```
// Unordered (combinations, Coin Change II): candidates outside
for c in nums: for t in c..target: ways[t] += ways[t - c]

// Ordered (sequences, Combination Sum IV): target outside
for t in 1..target: for c in nums: ways[t] += ways[t - c]
```

With candidates outside, all uses of `c` are added before any later candidate is considered, so each multiset is built in one fixed order. With the target outside, at every amount you may finish with any candidate, so `1+2` and `2+1` are counted separately. Interviewers love asking this.

### The cost of the reachability table

It uses `n × (target + 1)` bytes. That's fine for thousands of candidates and targets in the thousands, but not for a target of a billion. In that case, mention cheaper partial checks such as "the GCD of the candidates must divide the remainder", or a single row `canMake[r]` using all candidates (weaker, but O(target) memory).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// reachability: canMake[i][r] = can r be formed from sorted[i..]
for (let i = n - 1; i >= 0; i--) {
  const row = new Uint8Array(target + 1);
  for (let r = 0; r <= target; r++) {
    row[r] = canMake[i + 1]![r]! | (r >= c ? row[r - c]! : 0);
  }
  canMake[i] = row;
}

const go = (start: number, remaining: number): void => {
  if (remaining === 0) { out.push([...cur]); return; }
  for (let j = start; j < n && out.length < limit; j++) {
    const c = sorted[j]!;
    if (c > remaining) break;
    if (!canMake[j]![remaining - c]) continue;   // never enter a dead branch
    cur.push(c);
    go(j, remaining - c);                        // j, not j + 1: reuse allowed
    cur.pop();
  }
};

// L3
for (let t = 1; t <= target; t++) {
  let sum = 0;
  for (const c of nums) if (c <= t) sum = (sum + ways[t - c]!) % MOD;
  ways[t] = sum;
}
```

## Complexity

Let `n` be the number of candidates, `T` the target, `A` the number of answers returned and `L` their maximum length (at most `T / min(candidates)`).

| Function | Time | Space |
| --- | --- | --- |
| L1 (sort + break) | Exponential in the worst case: O(n^(T/min)) loosely. Usually close to the output size. | O(L) recursion, plus the output |
| L2 (with `canMake`) | O(n log n + n · T) to prepare, then O(A · L · n) for the search | O(n · T) for the table |
| `combinationSum4` | O(n · T) | O(T) |

## Common mistakes

1. **Recursing from `i + 1`.** That forbids reuse, so `[2, 2, 3]` is never found.
2. **Recursing from `0`.** That allows reuse but also produces `[2, 3, 2]` and `[3, 2, 2]` as separate answers.
3. **`continue` instead of `break` on a sorted array**, or `break` on an unsorted array. The first wastes time; the second misses answers.
4. **Forgetting to copy `cur`** when recording an answer.
5. **Using one shared reachability row for every index.** "Can r be made from all candidates" is true more often than "from candidates j and later", so you still enter dead branches. The evens-plus-301 test catches this partly; the per-index table is what fixes it.
6. **Swapping the loops in L3**, which counts combinations instead of sequences (and gives 4 instead of 7 for `[1, 2, 3]`, target 4).
7. **Forgetting the modulo**, or applying it only at the end. Intermediate values pass 2^53 and lose precision long before the end.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| `[2,3,6,7]`, 7 and `[2,3,5]`, 8 | The classic examples. |
| no answer, target 0, empty candidates | Edge cases: `[]` vs `[[]]`. |
| random vs "every count" brute force | Correctness, and no duplicate multisets (mistakes 1 and 2). |
| `RangeError` cases | The input contract. |
| exact lexicographic order | L2's ordering rule. |
| random inputs sorted, no duplicates | Ordering holds on many inputs. |
| `limit` behaviour | 0, smaller than the total, larger than the total, invalid. |
| first 500 of a huge answer set | Must stop early; can't build everything and sort. |
| evens plus 301 | Must not wander in dead branches (mistake 5). |
| unreachable target | Returns `[]` at once. |
| Combination Sum IV basics and edge cases | Ordered counting, target 0 is 1. |
| L3 vs plain recursion | DP correctness. |
| `[1, 2]`, 30 is a Fibonacci number; target 10,000 | Modulo handling and speed (mistake 7). |

## How to test

```bash
cd practice/dsa
npm test -- 082
npx vitest 082                  # watch mode
npx vitest run 082 -t "L2"      # one level
npm run test:solution -- 082
```

## Follow-up questions to expect

- **"Each candidate can be used at most once, and the input has duplicates."** That's Combination Sum II (085): recurse from `i + 1` and skip equal values at the same depth.
- **"Return the combination with the fewest numbers."** Don't list everything. That's Coin Change (117): BFS over remainders or DP `best[t] = 1 + min(best[t − c])`. Reconstruct the path by storing which coin gave the best value.
- **"The target is 10^9."** Listing is hopeless and the DP table is too big. If only counts are needed and candidates are few, use generating functions or matrix exponentiation on the linear recurrence. If only feasibility is needed, the Frobenius / GCD reasoning tells you which large targets are reachable.
- **"Stream combinations to a client page by page."** Make the search resumable: either a generator (see question 081, L2) or a cursor that stores `cur` and the loop position. Because the order is lexicographic, a page token can just be the last combination returned.
- **"How would you test this?"** A tiny brute force that tries every count of every candidate, compared on random inputs, plus hand-picked edge cases and a timing test with lots of dead branches. That's exactly what this question's test file does.
