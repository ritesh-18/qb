# 060 · Count Good Nodes in Binary Tree: Solution and analysis

## Why interviewers ask this

- **It's the clean example of passing state down the tree.** Diameter (053) and balance (054) pass results **up** from children. Here the information needed at a node (the largest value above it) comes from **ancestors**, so it's passed down as a parameter. Recognising which direction the information flows is the main tree skill.
- **It catches the quadratic version.** Keeping the whole path and scanning it at every node is correct and O(n · h). The interviewer wants you to see that one number, the running maximum, is all you need.
- **The k-variant tests data-structure knowledge.** Once one number isn't enough, you need to count "how many path values are greater than v" quickly, with values added and removed as the DFS goes down and back up. That's a Fenwick tree or an order-statistic structure.
- **It's real.** "Is this the highest value so far along this path?" appears in price-history records (new all-time highs on each branch of a scenario tree), in permission inheritance (a resource is accessible if no ancestor folder is more restrictive) and in tracing the peak latency along a call path.

**At SDE-2 level, they expect you to:** write the O(n) top-down DFS quickly, do it iteratively, and for the k-variant explain the add-on-enter, remove-on-exit pattern and pick a suitable counting structure.

## The key idea

A node is good if `node.val >= max(values above it)`. You don't need the whole path, only its maximum, and the maximum for a child is `max(maxAbove, node.val)`:

```
                 3   max above: -∞ → good, pass down 3
                / \
   max 3  →    1   4   ← max 3: good, pass down 4
              /   / \
  max 3 →    3   1   5  ← max 4: good (5 >= 4)
          good  not good
```

With an explicit stack, push `(child, newMax)` pairs. Each node is processed in O(1).

For L3, one number isn't enough: you need **how many** path values are greater than `node.val`. Keep the path values in a **Fenwick tree** indexed by value rank. When the DFS enters a node, query "how many path values are ≤ node.val" (so greater = path size − that), then add the node's value. When it leaves the node's subtree, remove the value again. The structure always holds exactly the current root-to-node path.

## How to recognise this pattern

Clues that point to "pass state down the tree":

- The condition at a node depends on its **ancestors** (the path from the root), not on its descendants.
- Words like "on the path from the root", "so far", "above it", "inherited".
- The brute force carries the whole path and scans it.

Other problems that use it: **Path Sum / Path Sum II**, **Sum Root to Leaf Numbers**, **Validate BST (061)** (passes allowed min and max down), **Maximum Difference Between Node and Ancestor**, **Pseudo-Palindromic Paths** (passes a parity bitmask down).

## Approaches

**1. Carry the whole path: O(n · h) time.** At each node, compare with every value on the path. O(n²) on a chain.

**2. Carry only the maximum: O(n) time, O(h) space.**

```
count(node, maxAbove):
  if node is null: return 0
  good = node.val >= maxAbove ? 1 : 0
  m = max(maxAbove, node.val)
  return good + count(node.left, m) + count(node.right, m)
answer = count(root, -infinity)
```

**3. The same with an explicit stack of `(node, maxAbove)` pairs.** O(n) time, no recursion limit. This passes L2.

**4. (L3) Path multiset in a Fenwick tree: O(n log n).** Add on enter, remove on exit, count "greater than" with a prefix sum.

**How to talk through it:** "To decide if a node is good I only need the largest value above it, so I'll pass that down as I go. Each child gets max of what its parent received and the parent's value. That's one visit per node, O(n). To handle deep trees, I'll push (node, max) pairs onto a stack instead of recursing."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Count good nodes | Pass the running maximum down. `>=`, not `>`. |
| L2 | O(n), no recursion | Stack of `(node, maxAbove)` pairs. |
| L3 | Up to k greater ancestors | Fenwick tree over value ranks holding the current path. Each node is pushed twice (enter, exit) so the iterative DFS knows when to remove its value. |

### Why the iterative L3 needs an "exit" event

In the recursive version, removing the value after both recursive calls is automatic: it happens when the function returns. With an explicit stack there's no "return", so push the node a second time, marked `exit`, **before** pushing its children. Because a stack is last-in, first-out, the exit marker is popped only after the whole subtree has been processed. This is the general way to turn any "do something before and after the children" recursion into a loop.

### Why a Fenwick tree

The path changes by one value at a time (add or remove), and each query asks "how many values are ≤ v". A Fenwick tree (binary indexed tree) does both in O(log n) with an array and a few lines of code. Values can be any integers, so first **compress** them: sort the distinct values and use each value's rank (1, 2, 3, ...) as its index. A balanced BST with subtree sizes, or a segment tree, would also work.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function goodNodes(root: TreeNode | null): number {
  if (!root) return 0;
  let count = 0;
  const stack: [TreeNode, number][] = [[root, root.val]];
  while (stack.length > 0) {
    const [node, maxAbove] = stack.pop()!;
    if (node.val >= maxAbove) count++;
    const nextMax = Math.max(maxAbove, node.val);
    if (node.left) stack.push([node.left, nextMax]);
    if (node.right) stack.push([node.right, nextMax]);
  }
  return count;
}

// goodNodesWithK, main loop (fenwick holds the ranks of the values on the current path)
const [node, exit] = stack.pop()!;
const r = rank.get(node.val)!;
if (exit) { fenwick.add(r, -1); pathSize--; continue; }
const greater = pathSize - fenwick.prefix(r);     // path values > node.val
if (greater <= k) count++;
fenwick.add(r, 1);
pathSize++;
stack.push([node, true]);                          // popped after the whole subtree
if (node.right) stack.push([node.right, false]);
if (node.left) stack.push([node.left, false]);
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `goodNodes` | O(n) | O(h) to O(n) for the stack |
| `goodNodesWithK` | O(n log n): sorting for ranks, plus O(log n) per Fenwick operation | O(n) |
| Path-scanning brute force | O(n · h), O(n²) on a chain | O(h) |

## Common mistakes

1. **Using `>` instead of `>=`.** A node equal to the maximum above it is good.
2. **Starting the maximum at 0.** With negative values the root (or other nodes) can be wrongly marked bad. Start with the root's own value, or `-Infinity`.
3. **Updating a shared "max" variable** instead of passing it per path. When the DFS moves to a different branch, the maximum from the old branch must not apply. Passing it with each stack entry solves this.
4. **Counting the node against itself** in L3. Query the Fenwick tree **before** adding the node's value.
5. **Forgetting to remove values on exit** in L3, so values from finished branches pollute other branches.
6. **Indexing a Fenwick tree by raw value.** Values can be negative or huge; compress them to ranks.
7. **Recursion on 100,000-deep chains.**

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | The basic rule. |
| empty and single node | Base cases. |
| all equal values | Mistake 1. |
| negative values | Mistake 2. |
| 300 random trees vs the path-scanning reference | Broad correctness, with many repeated values. |
| increasing 100,000-node chain | Every node good; no recursion. |
| decreasing 100,000-node chain | Only the root is good. |
| perfect tree, value = depth | 262,143 nodes, all good: linear time on a wide tree. |
| a huge value near the top | Branch-local maximum (mistake 3): it hides one branch, not the other. |
| L3 k = 0 and a hand-checked k = 1 | Matches L1, and the "strictly greater" count. |
| L3 invalid k | `RangeError` for negative and fractional k. |
| L3 empty tree, large k | Base cases. |
| L3 decreasing chain of 2,000 | Node i has exactly i greater ancestors. |
| L3 300 random trees, k from 0 to 4 | Broad correctness, including mistakes 4 and 5. |
| L3 decreasing 100,000 chain, k = 50,000 | The brute force would do billions of comparisons; O(n log n) is fast. |

## How to test

```bash
cd practice/dsa
npm test -- 060
npx vitest 060                  # watch mode
npx vitest run 060 -t "L2"      # one level
npm run test:solution -- 060
```

## Follow-up questions to expect

- **"Return the good nodes, not just the count."** Push the node into a result list instead of incrementing. If they want them in a particular order (pre-order, level order), use that traversal.
- **"A node is good if it's greater than the average of its ancestors."** Pass down `(sum, count)` instead of the maximum. Any summary that can be updated in O(1) per step works this way: max, min, sum, count, XOR, a bitmask.
- **"A node is good if it's the k-th largest or more on its path."** That's L3: you need order statistics over the path, so a Fenwick tree over ranks, or an order-statistic tree. The add-on-enter, remove-on-exit pattern stays the same.
- **"The tree is huge and distributed (each machine holds a subtree)."** Each machine needs only the running maximum from the path above its subtree, one number. The parent machine sends it down; each machine counts locally and returns its count. This works because the state passed down is small.
- **"Why not use a sorted array for the path in L3?"** Inserting into a sorted array is O(h) because elements shift, which makes the whole thing O(n · h) again. The Fenwick tree keeps both insert and query at O(log n).
