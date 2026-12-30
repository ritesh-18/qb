# 113 · House Robber II: Solution and analysis

## Why interviewers ask this

- **It tests whether you can reduce a new problem to one you've solved.** The circle looks like it needs a new idea. It doesn't: break the circle into two straight streets and reuse question 112. Interviewers watch for that reduction more than for the code.
- **Circular constraints are common.** Round-robin schedules, ring buffers, seating around a table, and "the first and last day of the week are adjacent" all have the same wrap-around problem. The trick of "fix what happens at the join, then solve a line" works for all of them.
- **The tree version (L3) is a different kind of DP.** Instead of a left-to-right loop, the state lives on each node and is combined bottom-up. Interviewers at Google and Amazon use it to see if you can return more than one value from a recursive function.

**At SDE-2 level, they expect you to:** spot the two-line reduction quickly, explain why it's complete (every valid plan is covered), and write the tree version with a pair of values per node.

## The key idea

In a circle, houses `0` and `n - 1` can't both be robbed. So every valid plan either **skips house 0** or **skips house n - 1** (or both). Each of those is a straight street:

```
circle:   [ h0  h1  h2  h3  h4 ]   h0 and h4 touch

case A: skip h0      →  straight street  [ h1  h2  h3  h4 ]
case B: skip h4      →  straight street  [ h0  h1  h2  h3 ]

answer = max(rob(A), rob(B))
```

A plan that skips both is covered by either case, so nothing is missed. And neither case can contain both ends, so nothing invalid is counted.

**The tree (L3).** For each node compute two numbers:

```
with(node)    = node.val + without(left) + without(right)
without(node) = max(with(left), without(left)) + max(with(right), without(right))
```

If you rob the node, its children must be skipped. If you skip it, each child is free to be robbed or not, whichever is better.

## How to recognise this pattern

- **Circular:** "the array is circular", "the last element is next to the first". Think: split into cases by what happens at the join, then solve the linear problem.
- **Tree DP:** a choice at each node that limits its children or parent, and you need a global best. Think: return a small tuple from each subtree.

Same pattern: **Maximum Sum Circular Subarray** (split into "doesn't wrap" and "wraps"), **Gas Station**, **Binary Tree Cameras** and **Maximum Independent Set on a tree** (tree DP with states per node), **Diameter of Binary Tree** (return one value, track another).

## Approaches

**Circle:**

1. **All subsets: O(2^n · n).** Only for test references.
2. **DP with a "was house 0 robbed?" flag: O(n).** Correct but fiddly: two parallel tables.
3. **Two linear runs: O(n) time, O(1) space.** The clean answer. Index the original array with a range `from..to` instead of slicing, so no extra memory is used.

**Tree:**

1. **Recursion "rob this node, or rob the children" without memo:** each node is visited from its parent and its grandparent, so the work grows exponentially with depth.
2. **Memoise by node:** O(n) time, a `Map` of size n.
3. **Return a pair `[with, without]` per node:** O(n), no memo needed, because each subtree is solved once. Do it iteratively if the tree may be very deep.

How to explain it: "The only new rule is that the ends touch, so I'll split on that. One run without the first house, one run without the last, take the max. For the tree, a single number per node isn't enough because the parent needs to know whether the child was robbed, so I return two numbers."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Circle of houses | Reduce to two straight streets. Handle `n = 1` separately, because both ranges would be empty. |
| L2 | O(1) space, 300,000 houses | Run the 112 loop over an index range instead of copying with `slice`. |
| L3 | Tree of houses | Two values per node, computed children first. An iterative post-order avoids stack overflow on a 5,000-deep chain. |

### Why `n = 1` is special

With one house, "skip the first" and "skip the last" both remove the only house, so the two runs give `0`. But a single house has no neighbour, so the answer is `nums[0]`. This edge case is the most common bug in this problem.

### Iterative post-order

The reference collects nodes in an order where every parent comes before its children (a stack-based pre-order), then processes that list backwards. By the time it reaches a node, both children are done. It's the same as recursion, without the call stack. Recursion is fine for balanced trees; say in the interview that you'd switch to the iterative form for very deep trees.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function robRange(nums: number[], from: number, to: number): number {
  let skip = 0, take = 0;
  for (let i = from; i <= to; i++) {
    const next = Math.max(take, skip + nums[i]);
    skip = take;
    take = next;
  }
  return take;
}

export function robCircle(nums: number[]): number {
  const n = nums.length;
  if (n === 0) return 0;
  if (n === 1) return nums[0];
  return Math.max(robRange(nums, 0, n - 2), robRange(nums, 1, n - 1));
}

// L3, per node (children already processed):
withNode.set(node, node.val + lWithout + rWithout);
withoutNode.set(node, Math.max(lWith, lWithout) + Math.max(rWith, rWithout));
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `robCircle` | O(n), two passes | O(1) |
| `robTree` | O(n) | O(n) for the node list and the two maps (O(h) with recursion, where h is the height) |

## Common mistakes

1. **Forgetting `n = 1`.** Both ranges are empty and you return `0` instead of `nums[0]`.
2. **Running the circle as one straight street.** `[5, 1, 1, 5]` gives 10 instead of 6.
3. **Excluding both ends in one run** (`nums[1..n-2]`). That misses plans that use one of the ends: `[1, 2, 3, 1]` would give 3 instead of 4.
4. **Copying with `slice`.** Correct, but it allocates two arrays of size `n`, which breaks the O(1) space requirement.
5. **Tree: "alternate levels".** Taking the sum of even levels or odd levels is wrong: the best plan can skip two levels in a row (`1 → 2 → 3 → 100`: take 2 and 100).
6. **Tree: returning a single number.** Then the parent can't tell whether the child was robbed, and you end up re-solving grandchildren, which is exponential.
7. **Deep recursion.** A chain of many thousands of nodes can blow Node's call stack.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| small circle examples | The two-run reduction. |
| empty, one, two houses | Mistake 1 and the two-house case. |
| first and last are neighbours | Mistake 2: `[5, 1, 1, 5]` must give 6. |
| rejects negative amounts | Validation. |
| matches brute force on random circles | Seeded comparison with a subset enumeration that knows about the wrap-around. |
| 300,000 houses, alternating circle | Linear time, and an exact large answer. |
| tree examples | The two-value recurrence. |
| skipping two levels | Mistake 5. |
| random trees vs brute force | Every subset of nodes, checked for parent–child conflicts. |
| deep chain and 100,000 nodes | No stack overflow, linear time. |

## How to test

```bash
cd practice/dsa
npm test -- 113
npx vitest 113                  # watch mode
npx vitest run 113 -t "L2"      # one level
npm run test:solution -- 113
```

## Follow-up questions to expect

- **"Return which houses in the circle."** Run the reconstruction from question 112 on whichever of the two ranges won, then shift the indices back by the range's start.
- **"What if the tree is a general graph?"** Maximum-weight independent set on a general graph is NP-hard, so there's no polynomial algorithm known. Trees (and graphs close to trees) are the special cases where DP works. Saying this shows you know where the technique stops.
- **"The tree has 10 million nodes and is stored on disk."** Process it in post-order in a streaming fashion: each node only needs its children's two numbers, so you can discard a subtree's data once the parent is done.
- **"A circle, but you must leave `k` houses between robberies."** Split on the join again: fix the first robbed house among positions `0..k` (or none of them), then solve the remaining straight segment, which ends `k` houses before the fixed one wraps around. That's `k + 2` linear runs, so O(k · n).
- **"Maximum Sum Circular Subarray?"** A similar split: the best subarray either doesn't wrap (Kadane's algorithm) or wraps, in which case it's the total minus the minimum subarray. Edge case: if every number is negative, the wrapping answer is empty and invalid.
