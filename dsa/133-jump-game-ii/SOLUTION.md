# 133 · Jump Game II: Solution and analysis

## Why interviewers ask this

- **It's BFS in disguise.** The fewest jumps is a shortest path in an unweighted graph. The clever part is noticing that each BFS layer is a contiguous range of indices, so you don't need a queue at all, just two pointers.
- **It punishes the wrong greedy.** "Always take the longest jump" sounds right and is wrong. Interviewers like problems where the obvious greedy fails and the correct greedy needs a reason.
- **It's a natural follow-up to Jump Game (question 132).** If you solved that with `reach`, this asks: can you also count *how many* steps it took?
- **Real versions:** fewest hops for a message through relays with different ranges, fewest refuelling stops (a close cousin, LeetCode 871), fewest stages to promote a build through environments.

**At SDE-2 level, they expect you to:** explain the O(n²) DP, then recognise the layered BFS and code it in O(n). Handle "unreachable" without being told, and be able to rebuild the actual path.

## The key idea

Think of BFS from index 0. Layer `k` is every index you can reach in exactly `k` jumps (and not fewer). Because you can jump *up to* `nums[i]` steps, each layer is a **contiguous range**:

```text
 nums:   2  3  1  1  4
 index:  0  1  2  3  4

 layer 0: [0]          furthest from layer 0 = 0 + 2 = 2
 layer 1: [1 .. 2]     furthest from layer 1 = max(1+3, 2+1) = 4
 layer 2: [3 .. 4]     contains the last index → answer 2
```

So walk `i` from left to right and keep two numbers:

- `layerEnd`: the right edge of the current layer.
- `furthest`: the furthest index reachable from anything scanned so far, which is the right edge of the next layer.

When `i` reaches `layerEnd`, the current layer is finished: count one jump and set `layerEnd = furthest`. If `furthest` didn't move past `i`, the next layer is empty and the end is unreachable.

## How to recognise this pattern

- "**Minimum number of steps**" where each position lets you move **up to** some distance. "Up to" makes the BFS layers contiguous.
- An O(n²) DP exists where `dist[j] = min(dist[i] + 1)` over earlier `i` that can reach `j`.
- The graph is implicit and edges only go forward.

Other problems that use the same layered-reach idea:

- **Minimum Number of Taps to Open to Water a Garden** and **Video Stitching**: each tap or clip covers a range, and you want the fewest that cover `[0, n]`.
- **Minimum Number of Refuelling Stops**: a variant where you choose which stations to use. It needs a max-heap instead of a plain max, but it's the same "extend coverage one step at a time" thinking.
- **Word Ladder** and other unweighted shortest paths: the general BFS this problem specialises.

## Approaches

**1. DP, O(n × max value).** `dist[0] = 0`. For each reachable `i`, relax `dist[i+1 .. i+nums[i]]`. Correct and easy to explain, but O(n²) or worse.

```text
dist = [0, ∞, ∞, ...]
for i in 0..n-1: for s in 1..nums[i]: dist[i+s] = min(dist[i+s], dist[i] + 1)
```

**2. BFS with a queue, O(n²) edges in the worst case.** Correct, and it shows you see the graph. But each index has up to `nums[i]` edges, so it's no faster unless you skip indices already visited (which turns it into approach 3).

**3. Layered greedy, O(n) time, O(1) space.** The implicit BFS above. Each index is looked at once.

**Why "take the longest jump" fails:** `[2, 5, 1, 1, 1, 1]`. From 0, the longest jump lands on index 2 (value 1), which then needs four more jumps. The right move is a short jump to index 1 (value 5), which reaches the end. The layered approach doesn't commit to a jump. It considers every index in the layer and keeps the one that reaches furthest.

**How to talk through it:** "This is shortest path, so BFS. The layers are contiguous ranges because shorter jumps are allowed. I don't need a queue: one pointer marks the end of the current layer, and one tracks how far the next layer goes."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Fewest jumps, `-1` when unreachable | Detect an empty next layer: `furthest <= i` at the end of a layer. |
| L2 | O(n) time, O(1) space, 200,000 elements with huge values | The layered greedy. Loop only to `last - 1`: you never jump *from* the last index. |
| L3 | The actual path | For each layer, remember the index that produced `furthest`. Those indices form a valid shortest path. |

### Why the loop stops before the last index

If the loop included `i = last`, then whenever `last` is exactly the end of a layer, you'd count an extra jump. Stopping at `last - 1` (or returning as soon as `layerEnd >= last`) avoids that. `[1, 1, 1]` is a good test: the answer is 2, not 3.

### Rebuilding the path in O(n) (L3)

Let `b` be the index in layer `k` with the largest `b + nums[b]`. That value is the right edge of layer `k + 1`, and every index in layer `k + 1` lies between `b + 1` and `b + nums[b]`. So **`b` can reach every index in the next layer**. That means the chain of these "best" indices, one per layer, is a legal path, and it has exactly one index per layer, so it's a shortest path. No parent array needed.

```text
 layer 0: best = 0 (reach 2)
 layer 1: best = 1 (reach 4)  ← index 1 is inside layer 1
 path: 0 → 1 → 4
```

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function minJumps(nums: number[]): number {
  if (nums.length === 0) throw new RangeError('nums must not be empty');
  const last = nums.length - 1;
  let jumps = 0, layerEnd = 0, furthest = 0;
  for (let i = 0; i < last; i++) {
    furthest = Math.max(furthest, i + nums[i]!);
    if (i === layerEnd) {                 // finished scanning this layer
      if (furthest <= i) return -1;       // next layer is empty
      jumps++;
      layerEnd = furthest;
      if (layerEnd >= last) return jumps;
    }
  }
  return jumps;                            // last === 0
}

// L3: same loop, but remember which index produced `furthest`
if (i + nums[i]! > furthest) { furthest = i + nums[i]!; bestIndex = i; }
if (i === layerEnd) {
  if (furthest <= i) return null;
  jumpFrom.push(bestIndex);
  layerEnd = furthest;
  if (layerEnd >= last) break;
}
return [...jumpFrom, last];
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `minJumps` | O(n) | O(1) |
| `jumpPath` | O(n) | O(answer) for the path itself |
| DP brute force | O(n × max value) | O(n) |

## Common mistakes

1. **Looping to the last index,** which adds one extra jump when the last index is exactly the end of a layer.
2. **Assuming the end is always reachable** (LeetCode guarantees it, this version doesn't). Without the `furthest <= i` check, `[1, 0, 2]` returns a wrong number instead of `-1`.
3. **Greedily taking the longest jump from the current index** instead of the index in the layer that reaches furthest.
4. **Counting a jump for a single-element array.** `[0]` needs 0 jumps.
5. **Using a real queue with `shift()`.** It's O(n) per call in JavaScript, which turns a linear BFS into a quadratic one.
6. **Rebuilding the path by storing a parent for every index.** It works but costs O(n) memory, and it's easy to point a parent outside the previous layer. The "best index per layer" chain is simpler.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | Core behaviour. |
| single element | 0 jumps (mistake 4). |
| unreachable cases | `-1`, including a leading zero (mistake 2). |
| all ones, one big jump | All ones checks the "last index is a layer end" case (mistake 1). |
| empty input | The `RangeError` contract. |
| 500 random arrays vs the DP | An independent brute-force reference with small values, so many arrays are unreachable. |
| `[2, 5, 1, 1, 1, 1]` | Catches "take the longest jump" (mistake 3). |
| 200,000 elements with huge values | The DP would need about 2 × 10¹⁰ steps. |
| unreachable on 200,000 elements | The stuck check must also be O(n). |
| L3 path checks | Starts at 0, ends at the last index, every step is legal, and the length matches the DP's minimum. Any shortest path is accepted. |
| L3 path on 200,000 elements | The reconstruction must be linear too. |

## How to test

```bash
cd practice/dsa
npm test -- 133
npx vitest 133                  # watch mode
npx vitest run 133 -t "L2"      # one level
npm run test:solution -- 133
```

## Follow-up questions to expect

- **"Each jump has a cost and you want the cheapest path."** The layers trick only works when every jump costs the same. With costs, use Dijkstra, or a DP with a monotonic deque if the cost structure allows it (for example Jump Game VI, where you add `nums[j]` and can jump up to `k`).
- **"How many different shortest paths are there?"** Do the DP with a count alongside the distance: when you find an equal distance, add the counts. It's O(n²) in general, or O(n) with prefix sums over each layer, since every index in a layer has the same distance.
- **"Can you prove the greedy is optimal?"** It's exactly BFS: layer `k` holds every index at distance `k`. BFS finds shortest paths in unweighted graphs, so the layer that first contains the last index gives the answer.
- **"What if you can also jump backwards?"** Then layers are no longer contiguous ranges. Use a real BFS with a visited set (see Jump Game III in question 132).
- **"The array is a stream and very long."** The algorithm only looks at each element once and keeps three numbers, so it can process a stream. It can't answer until it sees the last element, but memory stays O(1).
