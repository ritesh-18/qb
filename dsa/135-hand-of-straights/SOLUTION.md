# 135 · Hand of Straights: Solution and analysis

## Why interviewers ask this

- **It's a short greedy with a one-line proof.** The smallest card left in the hand has nothing smaller to sit behind, so it *must* start a group. Interviewers want to hear that sentence, because it's what makes the greedy safe.
- **It tests data-structure choice.** The idea is easy; making it fast is where people trip. Repeated `indexOf` and `splice` on an array is O(n²). A count map plus sorted keys is O(n log n).
- **It mixes hashing, sorting and counting,** which covers several topics in one 20-minute question. It also appears under another name, "Divide Array in Sets of K Consecutive Numbers".
- **Real versions:** grouping consecutive time slots into fixed-length bookings, packing sequential IDs into fixed-size batches, checking that a log of sequence numbers can be split into complete windows.

**At SDE-2 level, they expect you to:** state the greedy and why it's correct, write the count-map version in O(n log n), handle duplicates and the "length not divisible" shortcut, and talk about a faster version when values are bounded.

## The key idea

Look at the smallest value `v` still in the hand. It can't be the second or third card of any group, because that would need `v - 1`, which isn't there. So every remaining copy of `v` starts a group `[v, v+1, …, v+groupSize-1]`.

If `v` has `c` copies left, then `c` groups start at `v`, and each of `v+1 … v+groupSize-1` must have at least `c` copies. Subtract `c` from all of them in one go.

```text
 hand = [1, 2, 3, 6, 2, 3, 4, 7, 8], groupSize = 3
 counts: 1:1  2:2  3:2  4:1  6:1  7:1  8:1

 v=1, c=1 → take 1,2,3       counts: 2:1  3:1  4:1  6:1  7:1  8:1
 v=2, c=1 → take 2,3,4       counts: 6:1  7:1  8:1
 v=3, c=0 → skip
 v=4, c=0 → skip
 v=6, c=1 → take 6,7,8       all zero → true
```

Handling all `c` copies at once is what keeps it fast when there are many duplicates.

## How to recognise this pattern

- You must split **everything** into groups with a fixed shape (consecutive, equal size).
- There's a natural "extreme" item (smallest, earliest, leftmost) that has only one possible role.
- Duplicates are allowed and matter.

Other problems that use the same "the smallest item must start something" idea:

- **Divide Array in Sets of K Consecutive Numbers** (LeetCode 1296): the same problem.
- **Split Array into Consecutive Subsequences** (LeetCode 659): runs of length *at least* 3. The greedy there is "extend an existing run if you can, otherwise start a new one".
- **Array of Doubled Pairs** (LeetCode 954): sort by absolute value, and the smallest must pair with its double.

## Approaches

**1. Sort, then remove runs with `indexOf` and `splice`, O(n²).** Correct, and it's the brute-force reference in the tests. Each removal shifts the array.

```text
sort cards
while cards not empty:
  start = cards[0]
  for k in 0..g-1: remove one copy of start+k (or fail)
```

**2. Sorted map / min-heap of values, O(n log n).** Keep counts in a map and the distinct values in a min-heap. Pop the smallest value whose count is still positive, and decrement the next `g` values. This is the usual Java answer with a `TreeMap`.

**3. Count map plus sorted distinct keys, O(n log n).** Sort the distinct values once. Walk them in order and subtract `c` from each run. The sort dominates. After it, each distinct value starts at most one batch of groups, and each batch costs `groupSize` map updates, which is at most the number of cards it removes. So the walk is O(n).

**Early exit:** if `hand.length % groupSize !== 0`, return `false` straight away.

**How to talk through it:** "The smallest card must start a group, since nothing smaller is left. So I count cards, go through the distinct values from small to large, and when a value still has `c` copies, I start `c` groups there and take `c` copies of each following value. If any value runs short, it fails."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Can the hand be split | Greedy from the smallest value. Validate `groupSize`, don't mutate the input. |
| L2 | O(n log n), 150,000 cards | Count map, sort distinct keys once, subtract whole batches of `c` at a time. |
| L3 | Return the groups | The same walk, with a callback that records `c` groups starting at `v`. The greedy order is the required output order. |

### Why one shared walk with a callback?

L1 and L3 do the same work; only what they record differs. Putting the walk in `split(hand, groupSize, onGroups)` keeps one copy of the tricky logic. L1 passes a no-op, and L3 builds the arrays. This is a small design point, but interviewers notice when you don't copy and paste the algorithm.

### Why the output order is unique (L3)

The greedy creates groups in increasing order of their first value, and all copies of a group are created together. So "sorted by first value, equal groups next to each other" describes exactly one list, which makes the test simple and deterministic.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function split(hand: number[], groupSize: number, onGroups: (start: number, times: number) => void): boolean {
  validate(groupSize);
  if (hand.length % groupSize !== 0) return false;
  const counts = new Map<number, number>();
  for (const v of hand) counts.set(v, (counts.get(v) ?? 0) + 1);
  const keys = [...counts.keys()].sort((a, b) => a - b);
  for (const v of keys) {
    const c = counts.get(v)!;
    if (c === 0) continue;                  // already used up by earlier groups
    for (let k = 0; k < groupSize; k++) {
      const have = counts.get(v + k) ?? 0;
      if (have < c) return false;           // not enough to extend all c groups
      counts.set(v + k, have - c);
    }
    onGroups(v, c);
  }
  return true;
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `isNStraightHand` | O(n log n), dominated by sorting the distinct values | O(n) for the map |
| `formStraights` | O(n log n) | O(n) for the map, plus the output |
| `indexOf` / `splice` brute force | O(n²) | O(n) |

If values are small and bounded (say, `0..10^5`), you can replace the sort with a counting array and get O(n + range).

## Common mistakes

1. **Iterating over the original hand order instead of the sorted values.** The greedy only works from the smallest value up.
2. **Taking one group at a time for each copy.** It's correct, but with many duplicates it does far more map work. Subtracting `c` at once is cleaner.
3. **Forgetting `c === 0` values.** After earlier groups use them up, those keys must be skipped, not treated as missing.
4. **Sorting with the default `sort()`.** JavaScript sorts as strings by default, so `[10, 9, -1]` sorts to `[-1, 10, 9]`. Always pass `(a, b) => a - b`.
5. **Mutating the caller's array** by sorting it in place.
6. **Not short-circuiting on `hand.length % groupSize !== 0`.** It isn't a bug, but it's a free check that interviewers expect you to mention.
7. **Assuming values are small** and using an array indexed by value. Values go up to 10⁹ and can be negative.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | Core behaviour, including the length check. |
| duplicates | Equal groups, a near miss, and all-equal cards (mistake 3). |
| empty, `groupSize` 1, negatives | Edge cases and negative keys. |
| values near ±10⁹ | Catches array-indexed-by-value solutions (mistake 7). |
| invalid `groupSize` | `RangeError` for 0 and 1.5. |
| input not modified | Mistake 5. |
| 500 random hands vs brute force | Independent check. Hands are built to be splittable about half the time. |
| 150,000 shuffled cards | The `splice` brute force is O(n²) and too slow. |
| many duplicates | 1,000 copies of each of 150 values: checks batch handling and the divisibility shortcut. |
| one card off in a big hand | The failure is at the very end, so nothing can stop early. |
| L3 order and duplicate groups | The output contract. |
| L3 random vs brute force | The brute force produces groups in the same greedy order. |

## How to test

```bash
cd practice/dsa
npm test -- 135
npx vitest 135                  # watch mode
npx vitest run 135 -t "L2"      # one level
npm run test:solution -- 135
```

## Follow-up questions to expect

- **"Groups can have any length of at least 3"** (Split Array into Consecutive Subsequences). Keep a map of "runs ending at value v". For each card in sorted order, extend a run ending at `v - 1` if one exists. Otherwise start a new run, but only if `v + 1` and `v + 2` are available. Greedy, O(n).
- **"Cards arrive one at a time; can you answer after each card?"** Not with a simple greedy, because a later small card can change everything. You can keep counts and re-check lazily, or restrict the question to "is the hand still possibly completable".
- **"Values are in a small range."** Use a counting array instead of a map and skip the sort: O(n + range) time.
- **"What if groupSize is huge, like n / 2?"** The walk is still O(n) after sorting, because each batch's cost is paid for by the cards it removes. Saying why is a good way to show you understand the amortised analysis.
- **"How would you do this in a database?"** Group by value to get counts, sort by value, and run the same walk in application code. For very large data, partition by value range, but you must handle runs that cross partition boundaries.
