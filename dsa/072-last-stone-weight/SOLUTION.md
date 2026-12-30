# 072 · Last Stone Weight: Solution and analysis

## Why interviewers ask this

- **L1 is a heap warm-up.** "Repeatedly take the two largest" is the textbook signal for a max-heap. Interviewers use it in the first 15 minutes to check that you can write or use a priority queue correctly, and that you know a heap gives O(log n) per operation where re-sorting gives O(n log n).
- **L3 is the real question.** Last Stone Weight II looks like the same problem, but the greedy heap answer is wrong. The interviewer wants to see whether you test your greedy idea against a counter-example and then reframe the problem: the final weight is the difference between two groups, which is a subset-sum (0/1 knapsack) problem. That reframing skill is what separates a strong SDE-2 candidate.
- **Real-world link.** The "always process the biggest item next" loop shows up in schedulers, in Huffman coding (which repeatedly merges the two *smallest* items with a min-heap), and in merge policies for storage engines. The subset-sum part shows up in load balancing: split jobs across two machines so the loads are as equal as possible.

**At SDE-2 level, they expect you to:** solve L1 with a heap in under 10 minutes, explain the complexity, and for L3, find the partition insight (possibly with a hint) and write the DP.

## The key idea

**L1:** the pile changes after each turn, and each turn needs the two largest values. A **max-heap** (a structure that always hands you the largest item in O(1) and lets you remove it or insert a new one in O(log n)) is built for exactly this.

```text
pile (max-heap): 8 7 4 2 1 1
pop 8, pop 7 → push 1      pile: 4 2 1 1 1
pop 4, pop 2 → push 2      pile: 2 1 1 1
pop 2, pop 1 → push 1      pile: 1 1 1
pop 1, pop 1 → nothing     pile: 1          answer 1
```

**L3:** follow one stone's weight through the smashes. Each smash computes `y - x`, so every original stone ends up added or subtracted in the final answer:

```text
stones 2 7 4 1 8 1
smash 2,4 → 2       (4 - 2)
smash 7,8 → 1       (8 - 7)
smash 1,1 → 0       (1 - 1)
smash 2,1 → 1       (4 - 2) - (8 - 7)   = 4 + 7 - 2 - 8
...
final = (sum of group A) - (sum of group B)
```

So the final weight is `|sum(A) - sum(B)|` for some split into two groups, and every split can actually be reached. To make it as small as possible, find the subset sum `s` closest to `total / 2` without going over. The answer is `total - 2s`.

## How to recognise this pattern

- **Heap (L1):** "repeatedly take the largest / smallest", "the next item to process is the biggest", and the set changes as you go (new items are added). Sorting once is not enough because new values appear.
- **Subset sum (L3):** "split into two groups", "minimise the difference", "assign + or - to each number", small values (here at most 30 stones and 100 each, so the sum is at most 3,000). Small total sums are a strong hint for a DP over sums.

Other problems with the same patterns: Huffman coding and Minimum Cost to Connect Sticks (heap); Partition Equal Subset Sum and Target Sum (subset sum).

## Approaches

### L1

| Approach | Time | Notes |
| --- | --- | --- |
| Sort the pile every turn | O(n² log n) | Simplest correct answer. Fine for 30 stones. |
| Keep a sorted array, binary-insert the new stone | O(n²) | Insert shifts the array. |
| **Max-heap** | **O(n log n)** | Build in O(n), at most n turns, each O(log n). |

```text
heap = maxHeap(stones)
while heap.size > 1:
    y = pop(); x = pop()
    if y != x: push(y - x)
return heap.size == 1 ? pop() : 0
```

Each turn removes at least one stone, so there are at most n turns.

### L3

| Approach | Time | Notes |
| --- | --- | --- |
| Use the L1 greedy | | **Wrong.** `[3, 3, 2, 2, 2]`: greedy leaves 2, the best is 0. |
| Try every +/- sign | O(2ⁿ · n) | Correct. Fine for 15 stones, too slow for 30. |
| **Subset-sum DP** | **O(n · total)** | `reachable[s]` = can some subset sum to s. At most 30 × 1,500 steps. |

```text
reachable = [true, false, ...] (size total/2 + 1)
for each stone w:
    for s from total/2 down to w:        // downwards: each stone used once
        reachable[s] ||= reachable[s - w]
s = largest reachable sum
return total - 2s
```

**How to talk through it in an interview:** for L1, say "I need the two largest repeatedly, and the set changes, so a max-heap". For L3, try the greedy first, then look for a counter-example yourself. Say "greedy fails here, so let me see what the final number actually is", expand a small example to show it is a signed sum, and the knapsack follows. Interviewers give a lot of credit for finding your own counter-example.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Simulate the smashing | Correctness: equal stones vanish, empty pile returns 0, don't mutate input, validate weights. |
| L2 | 200,000 stones | Max-heap with O(n) bottom-up build. O(log n) per turn. |
| L3 | You choose the pairs | Reframe as a partition into two groups. 0/1 subset-sum DP over sums up to total/2. |

### Why the heap is built bottom-up

Pushing n values one by one costs O(n log n). Building bottom-up (call sift-down on every non-leaf from the last one up to the root) costs O(n), because most nodes are near the bottom and sift down only a step or two. The total is still O(n log n) because of the turns, but it is a good detail to mention.

### Why the DP loops downwards

`reachable[s] ||= reachable[s - w]` reads a smaller index. If you loop upwards, `reachable[s - w]` might already include stone `w`, so the same stone gets used twice (that would be the unbounded knapsack). Looping downwards reads only values from before this stone was considered.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function lastStoneWeight(stones: number[]): number {
  checkStones(stones);
  const heap = new MaxHeap(stones);       // copies, then heapifies in O(n)
  while (heap.size > 1) {
    const y = heap.pop();
    const x = heap.pop();
    if (y !== x) heap.push(y - x);
  }
  return heap.size === 1 ? heap.pop() : 0;
}

export function lastStoneWeightII(stones: number[]): number {
  checkStones(stones);
  const total = stones.reduce((a, b) => a + b, 0);
  const half = Math.floor(total / 2);
  const reachable = new Uint8Array(half + 1);
  reachable[0] = 1;
  for (const s of stones) {
    for (let sum = half; sum >= s; sum--) {
      if (reachable[sum - s]) reachable[sum] = 1;
    }
  }
  for (let sum = half; sum >= 0; sum--) {
    if (reachable[sum]) return total - 2 * sum;
  }
  return total;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `lastStoneWeight` | O(n log n) | O(n) for the heap copy |
| `lastStoneWeightII` | O(n · total / 2) | O(total / 2) |

With L3's limits (30 stones, weight 100) the DP does at most 30 × 1,500 = 45,000 steps.

## Common mistakes

1. **Using the L1 greedy for L3.** It looks reasonable and passes the first example. `[3, 3, 2, 2, 2]` breaks it.
2. **Returning `heap.pop()` or `heap[0]` when the pile ends empty.** That gives `undefined`, not `0`. Test `[5, 5]` and `[]`. (Pushing a `0` stone back when two stones are equal happens to give the right answer, but it is wasted work and breaks if you ever validate weights inside the heap.)
3. **Sorting with `.sort()` and no comparator.** JavaScript compares numbers as strings: `[10, 9].sort()` is `[10, 9]` but `[9, 10, 1].sort()` is `[1, 10, 9]`.
4. **Using a min-heap by accident**, or a library heap whose default order is the opposite of what you assumed. Write one quick assertion on a tiny input.
5. **Mutating the caller's array** by heapifying it in place.
6. **Looping the knapsack upwards**, which lets one stone be used many times.
7. **Returning `reachable` sum instead of `total - 2 * sum`.** The answer is the difference between the two groups, not the size of one group.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| worked example | The README contract. |
| empty and single pile | Return 0 for nothing left, the stone itself for one. |
| equal stones destroy each other | Mistake 2: even and odd numbers of equal stones. |
| a difference goes back on the pile | The new stone must be smashed again. |
| invalid weights | `RangeError` for 0, negatives and fractions. |
| does not change the array | Mistake 5. |
| random piles vs sort-every-turn | A brute-force reference checks 200 random piles. |
| weights up to 1e9 | No assumptions about small values. |
| 200,000 stones (random and known answer) | O(n log n) passes in tens of milliseconds; re-sorting every turn does not finish. |
| L3 examples, small piles | Basic partition answers. |
| can beat the greedy | Mistake 1. |
| random piles vs try-every-sign | Proves the DP equals the true minimum on 60 random piles. |
| 30 stones of 100 | The maximum size, even and odd counts. |

## How to test

```bash
cd practice/dsa
npm test -- 072
npx vitest 072                  # watch mode
npx vitest run 072 -t "L2"      # one level
npm run test:solution -- 072
```

## Follow-up questions to expect

- **"Why is every split reachable in L3?"** Take the two groups. Smash the largest stone of the heavier group against the largest of the lighter group and put the remainder back into the heavier group; the difference between group sums stays the same and the number of stones drops by one. Repeat until one group is empty. A short argument like this is enough in an interview.
- **"What if weights go up to 10⁹ in L3?"** The DP over sums is then too big. With n up to about 40 you can use **meet in the middle**: split the stones into two halves, list all 2²⁰ subset sums of each half, sort one list, and binary-search for the best match. For larger n with large weights the problem is NP-hard in general, so you'd use an approximation (for example the greedy "put the next largest job on the lighter machine", which is how simple load balancers work).
- **"Can you make L3 use less memory or run faster?"** Use a bitset: treat `reachable` as a big integer and do `reachable |= reachable << w` for each stone. In JavaScript, `BigInt` shifts work; in C++, `std::bitset`. This is about 64 times faster.
- **"What if L1 had a billion stones that do not fit in memory?"** Sort them externally into chunks and observe that only the largest values matter early on; or note that the heap only needs to hold values that are still alive. In practice, ask about the value range: if weights are small, a counting array of size max-weight replaces the heap and each turn is O(1) amortised.
- **"Which heap does JavaScript provide?"** None in the standard library. In an interview, either write a 30-line binary heap (as here) or say which library you would use in production. Java has `PriorityQueue`, Python has `heapq` (a min-heap, so negate values for a max-heap), C++ has `priority_queue` (a max-heap by default).
