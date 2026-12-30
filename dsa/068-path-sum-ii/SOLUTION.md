# 068 · Path Sum II: Solution and analysis

## Why interviewers ask this

- **It's the cleanest test of backtracking.** You keep one path, add a node on the way down, remove it on the way back up, and copy the path only when you've found an answer. Getting "add, recurse, remove" right is the skill behind subsets, permutations, N-Queens and word search.
- **It checks you know what copying costs.** Many solutions pass `[...path, node.val]` into every call. That is correct and quietly O(n · h). An SDE-2 should notice.
- **The follow-up (Path Sum III) brings in prefix sums**, the same idea as "subarray sum equals K" on arrays. Seeing that the array trick carries over to root-to-node paths in a tree is what interviewers hope for.

**At SDE-2 level, they expect you to:** write the backtracking version cleanly in about 10 to 15 minutes, explain why you copy only at the leaf, handle "leaf only" and negative values, and solve Path Sum III with prefix sums in O(n) when asked.

## The key idea

**L1/L2: one shared path.** Walk down the tree keeping `path` and `sum`. At a leaf, if `sum === target`, push a **copy** of `path`. When you leave a node, pop it and subtract its value.

```
enter 5      path [5]          sum 5
enter 4      path [5,4]        sum 9
enter 11     path [5,4,11]     sum 20
enter 7      path [5,4,11,7]   sum 27   leaf, no match
leave 7      path [5,4,11]     sum 20
enter 2      path [5,4,11,2]   sum 22   leaf, match → copy
...
```

To do this without recursion, push a `'leave'` marker onto the stack when you enter a node. Children are pushed after it, so they are processed (entered and left) before the marker pops.

**L3: prefix sums on the current path.** Let `prefix(v)` be the sum from the root to `v`. A downward path from `u` (exclusive) to `v` sums to `prefix(v) − prefix(u)`. So the number of good paths ending at `v` is the number of ancestors `u` (including an imaginary one above the root with prefix 0) where `prefix(u) = prefix(v) − target`. Keep a count of prefixes **on the current root-to-node path** in a map, and remove a node's prefix when you leave it.

```
chain 10 → 5 → 3, target 8
prefixes on path: {0:1}
at 10: here=10, need 2 → 0      add 10
at 5:  here=15, need 7 → 0      add 15
at 3:  here=18, need 10 → 1 ✓   (the path 5 → 3)
```

## How to recognise this pattern

- "Return **all** paths / combinations / arrangements" → backtracking with one shared, mutable state and a copy at each answer.
- "Count sub-paths (or subarrays) with sum = K" → prefix sums plus a hash map of how often each prefix has been seen.
- Related problems: **Path Sum** (does any path exist?), **Subarray Sum Equals K** (the array version of L3), **Subsets / Permutations / Combination Sum**, **Binary Tree Paths**, **Sum Root to Leaf Numbers**.

## Approaches

**1. Brute force: build every path, then filter.** Enumerate all root-to-leaf paths as new arrays, sum each, keep the matches. O(n · h) time and memory.

**2. Better: track the sum, copy the path at each step.** `dfs(node, [...path, node.val], sum + node.val)`. Still O(n · h) because of the copies.

**3. Optimal: backtracking with one shared path.** O(n) for the walk plus O(output) for the copies.

```ts
const dfs = (n, sum) => {
  if (!n) return;
  path.push(n.val); sum += n.val;
  if (!n.left && !n.right && sum === target) result.push(path.slice());
  dfs(n.left, sum); dfs(n.right, sum);
  path.pop();
};
```

The reference does exactly this with an explicit stack and `'leave'` markers, so it survives a 100,000-deep tree.

**For L3:** brute force starts a DFS at every node: O(n · h), and O(n²) on a chain. Prefix sums make it O(n).

**How to talk through it:** "DFS from the root carrying the running sum. To avoid copying on every call I'll keep one path array and backtrack, copying only at a matching leaf. That makes it linear plus the output." For L3: "This is subarray-sum-equals-K on every root-to-node path, so prefix sums with a hash map, undoing the map entry when I leave a node."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | All root-to-leaf paths with the target sum | DFS, left before right, check only at leaves. |
| L2 | O(n + output), 100k-deep paths | Shared path with backtracking; explicit stack with `'leave'` markers; copy only on a match. |
| L3 | Count downward paths anywhere | Prefix sums with a map of counts along the current path; seed with `{0: 1}` so paths starting at the root count. |

### Why seed the L3 map with `{0: 1}`?

It stands for "the empty prefix above the root". Without it, paths that start at the root itself are never counted, because there's no ancestor whose prefix is 0.

### Why remove the prefix when leaving a node?

Only **ancestors** can be the start of a downward path. If a prefix from a sibling subtree stayed in the map, you would count "paths" that jump between branches. That's the most common L3 bug.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function pathSum(root: TreeNode | null, target: number): number[][] {
  const result: number[][] = [];
  if (root === null) return result;
  const path: number[] = [];
  let sum = 0;
  const stack: (TreeNode | 'leave')[] = [root];
  while (stack.length > 0) {
    const item = stack.pop()!;
    if (item === 'leave') { sum -= path.pop()!; continue; }
    path.push(item.val);
    sum += item.val;
    stack.push('leave');                       // processed after all of this node's children
    if (item.left === null && item.right === null) {
      if (sum === target) result.push(path.slice());
      continue;
    }
    if (item.right) stack.push(item.right);    // right first, so left is explored first
    if (item.left) stack.push(item.left);
  }
  return result;
}

// L3 core
const here = prefix + node.val;
if (leaving) { /* decrement seen[here], delete at 0 */ continue; }
count += seen.get(here - target) ?? 0;
seen.set(here, (seen.get(here) ?? 0) + 1);
stack.push({ node, prefix, leaving: true });
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `pathSum` | O(n + total output length) | O(h) for the path and stack (plus output) |
| `countPathSums` | O(n) | O(h) for the map and stack |

## Common mistakes

1. **Checking the sum at nodes that aren't leaves.** `[1, 2, null, 3]` with target 3 has no answer: the path 1 → 2 stops at a node that has a child.
2. **Pushing `path` instead of a copy.** Every stored answer then points at the same array, which is empty by the end.
3. **Stopping early when the sum exceeds the target.** Values can be negative, so a big sum can come back down.
4. **Treating an empty tree with target 0 as one empty path.** There are no root-to-leaf paths in an empty tree.
5. **Copying the path in every call** (`[...path, val]`): O(n · h).
6. **L3: forgetting the `{0: 1}` seed**, or forgetting to remove the prefix on the way back up.
7. **L3: brute force from every node.** O(n²) on a chain; the 100,000-zero chain has over five billion answers.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| standard example | Core behaviour and left-to-right order. |
| empty tree with target 0 | Mistake 4. |
| single node, match and no match | Base case; the root is a leaf. |
| only paths that end at a leaf | Mistake 1. |
| negatives, zeros, repeats | Two identical answers both appear; negative sums work (mistake 3). |
| 300 random trees vs brute force | Values from -3 to 3, many matches, against a copy-everything reference. |
| one 100,000-node path, and a deep non-match | No recursion; the output copy happens once. |
| 200,000-node comb under 1.5 s | Copying at every leaf is about five billion element copies (mistake 5). |
| complete tree of zeros | 2,048 answers, all of length 12: many copies, all correct. |
| L3 standard examples, edge cases | Including `[0, 0]` → 3 paths, which needs the seed (mistake 6). |
| L3 300 random trees vs brute force | Prefix logic, including removal on the way back up. |
| L3 100,000-deep chain of zeros | 5,000,050,000 paths in O(n) (mistake 7). |
| L3 large values | Sums up to 1e12 are still exact. |

## How to test

```bash
cd practice/dsa
npm test -- 068
npx vitest 068                  # watch mode
npx vitest run 068 -t "L2"      # one level
npm run test:solution -- 068
```

## Follow-up questions to expect

- **"Return the L3 paths themselves, not just the count."** You can't do better than the output size, which can be O(n²). Keep the current path and, at each node, scan back over the path summing until you've checked every start: O(n · h) plus output.
- **"Paths can go up and down (any path in the tree)."** Then it's a pairs problem: for each node as the top of the path, combine downward sums from the left and right subtrees. With small-to-large merging of prefix maps it's O(n log n); this is close to centroid decomposition territory and rarely expected in full.
- **"What if values are floating point?"** Comparing `sum === target` breaks because of rounding. Compare with a tolerance, or scale to integers (for money, store cents).
- **"Only return paths whose length is at most K."** Track the path length and stop going deeper once it hits K, or in L3 keep the prefix entries in a sliding window of the last K ancestors.
- **"Where does this come up outside interviews?"** Cost roll-ups in a category tree ("which chains of sub-categories add up to this budget?"), finding call-stack paths in a profiler's flame graph that account for a given amount of time, and checking budgets along an org chart.
