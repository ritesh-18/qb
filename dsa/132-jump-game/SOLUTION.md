# 132 · Jump Game: Solution and analysis

## Why interviewers ask this

- **It tests whether you can see that a greedy choice is enough.** Many people start with recursion or DP ("from each index, try every jump"). The insight is that you never need to know *which* path you took, only the furthest index any path can reach.
- **It's a good "prove your greedy" question.** Saying "I track the max reach" is easy. Explaining why that can't miss a valid path is what shows understanding.
- **The follow-ups test graph thinking.** Jump Game III (forwards or backwards) is no longer greedy. It's reachability in a graph with cycles, which needs BFS or DFS with a visited set.
- **It maps to real reachability checks:** "can a packet get from hop 0 to the last hop given each router's range", "can a game level be completed", "can a release reach production given each stage's allowed promotions".

**At SDE-2 level, they expect you to:** go straight to the O(n) greedy, or reach it quickly from the DP, explain why it's correct, and switch to BFS without hesitation when the rules change in L3.

## The key idea

Keep one number: `reach`, the furthest index you can get to using any of the indices seen so far. Walk left to right:

- If `i > reach`, you can't even stand on `i`. You're stuck.
- Otherwise, `reach = max(reach, i + nums[i])`.

```text
 index:  0  1  2  3  4
 nums:   3  2  1  0  4
 reach:  3  3  3  3  ✗   index 4 > reach 3 → stuck, answer false

 nums:   2  3  1  1  4
 reach:  2  4  …         reach 4 = last index → answer true
```

**Why it's correct:** the set of reachable indices is always a solid block `[0, reach]`. If you can reach index `j`, you can reach every index before it, because whatever jump passed over them could have been shorter (you may jump *up to* `nums[i]` steps). So the only thing that matters is the right edge of that block.

## How to recognise this pattern

- "You can move **up to** k steps" (not exactly k). That's what makes the reachable set a solid interval.
- The question asks "is it possible" or "how far", not "how many ways".
- A DP solution exists, but each state only cares about the best value so far.

Other problems that use the same "track the furthest reach" idea:

- **Jump Game II** (question 133): the same reach, counted in layers, gives the minimum number of jumps.
- **Video Stitching** and **Minimum Number of Taps to Open to Water a Garden**: intervals that extend coverage as far right as possible.
- **Merge Intervals**: keep extending the current block while the next one starts inside it.

## Approaches

**1. Recursion / DFS, exponential without memo.** From `i`, try every jump `1..nums[i]`. With a memo it becomes the DP below.

**2. DP, O(n × max jump) or O(n²).** `ok[i]` is true if index `i` is reachable. For each reachable `i`, mark `i+1 .. i+nums[i]`. Correct, but values up to 10⁹ make it hopeless.

```text
ok[0] = true
for i in 0..n-1: if ok[i]: for s in 1..nums[i]: ok[i+s] = true
```

**3. Greedy, O(n) time, O(1) space.** Track `reach` as above. Stop early when `reach >= last`.

A neat variant walks **backwards**: keep `goal = last`. For `i` from right to left, if `i + nums[i] >= goal`, set `goal = i`. The answer is `goal === 0`. It's the same idea from the other end, and some interviewers find it easier to follow.

**How to talk through it:** "The DP marks every reachable index. But the reachable indices always form a prefix, because jumps can be shorter. So I only need the right edge of that prefix. One pass, one variable."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Reachability of the last index | Greedy `reach`. A single element is already at the end. |
| L2 | `furthestReach`, O(n) time, O(1) space, 10⁹-sized values | `canJump` becomes `furthestReach(nums) === last`. One function, one loop. Cap at `last`. |
| L3 | Jump Game III: jump exactly ±`arr[i]` | No longer an interval, so greedy fails. BFS with a visited array: each index once, so cycles end. |

### Why the greedy stops working in L3

In L1, reachable indices form one block, so a single number describes them. In L3, from `i` you land on exactly two spots, and you can go left. Reachable indices are scattered, and you can loop (`[1, 1]`: 0 → 1 → 0 → …). That's a graph: each index is a node with up to two edges. Reachability in a graph is BFS or DFS with a visited set, O(n) because each node is processed once.

**BFS vs DFS here:** both are O(n). Prefer BFS or an explicit stack in JavaScript, because a recursive DFS on 200,000 indices can overflow the call stack.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function furthestReach(nums: number[]): number {
  if (nums.length === 0) throw new RangeError('nums must not be empty');
  const last = nums.length - 1;
  let reach = 0;
  for (let i = 0; i <= reach && i <= last; i++) {   // i > reach means we're stuck
    reach = Math.max(reach, i + nums[i]!);
    if (reach >= last) return last;
  }
  return reach;
}

export const canJump = (nums: number[]) => furthestReach(nums) === nums.length - 1;

export function canReachZero(arr: number[], start: number): boolean {
  // ...validate start...
  const seen = new Uint8Array(arr.length);
  const queue = [start]; seen[start] = 1;
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head]!, step = arr[i]!;
    if (step === 0) return true;
    for (const j of [i + step, i - step]) {
      if (j >= 0 && j < arr.length && !seen[j]) { seen[j] = 1; queue.push(j); }
    }
  }
  return false;
}
```

Using a head pointer instead of `queue.shift()` matters: `shift()` is O(n) on a plain array, which turns the BFS into O(n²).

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `canJump`, `furthestReach` | O(n) | O(1) |
| `canReachZero` | O(n) | O(n) for `seen` and the queue |
| DP brute force | O(n × max value) | O(n) |

## Common mistakes

1. **Not checking `i > reach`.** Without it, the loop happily "jumps" from indices you could never stand on, and `[0, 5]` returns true.
2. **Returning false for a single element.** `[0]` is already at the end.
3. **Using the DP with large values.** It's correct but O(n × 10⁹). The L2 test uses values up to 200,000 to catch it.
4. **Off-by-one on "reached the end":** compare with `nums.length - 1`, not `nums.length`.
5. **Trying the L1 greedy on L3.** Exact jumps in both directions break the "solid block" property.
6. **No visited set in L3.** `[1, 1]` loops forever.
7. **Recursive DFS in L3 on large input,** which overflows the stack in Node for long chains.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic true and false examples | Core behaviour. |
| single element | Catches mistake 2. |
| leading zero, zero in the middle | Catches mistake 1. |
| jumping over zeros | A zero is only a problem if you're forced to land on it. |
| empty input throws `RangeError` | The contract. |
| random arrays vs brute-force DP | Checks `canJump` and `furthestReach` against an independent reference. |
| `furthestReach` caps at the last index | A big jump shouldn't return an index outside the array. |
| 200,000 elements with values up to 200,000 | The DP would do about 2 × 10¹⁰ steps. |
| L3 backward path, loops, start on zero | Each branch of the BFS. |
| L3 invalid start | Includes the empty array. |
| L3 random vs DFS reference | Independent check. |
| L3 long chain of 1s | A recursive DFS overflows, `shift()` makes it O(n²); the BFS with a head pointer passes. |

## How to test

```bash
cd practice/dsa
npm test -- 132
npx vitest 132                  # watch mode
npx vitest run 132 -t "L2"      # one level
npm run test:solution -- 132
```

## Follow-up questions to expect

- **"What's the minimum number of jumps?"** That's Jump Game II (question 133). Same reach idea, processed in layers like BFS: each layer is one jump.
- **"Jumps cost energy and you have a budget."** Now it's a shortest-path problem: Dijkstra over indices, or a DP with a monotonic deque if costs have structure.
- **"Some indices are blocked and you can jump between minJump and maxJump"** (Jump Game VII). Use a sliding window count (or prefix sums) of reachable indices in `[i - maxJump, i - minJump]`. Still O(n).
- **"Jump to any index with the same value, plus ±1"** (Jump Game IV). BFS again, but group indices by value in a map and clear each group after using it once, or it becomes O(n²).
- **"How would you show the path?"** For L1, store, for each index, which earlier index first extended `reach` past it. For L3, store the BFS parent of each index and walk back from the zero.
