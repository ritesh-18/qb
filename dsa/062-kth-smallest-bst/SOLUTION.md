# 062 · Kth Smallest Element in a BST: Solution and analysis

## Why interviewers ask this

- **It tests whether you use the BST property.** A candidate who collects every value and sorts it has ignored the one fact that makes the problem easy: an in-order walk of a BST is already sorted.
- **It tests whether you can stop early.** Walking the whole tree and then indexing is O(n). The better answer stops after k visits, which needs an iterative walk (or a counter and an early return in recursion).
- **The follow-up is a real design question.** "The tree changes all the time and we query often" leads to an **order-statistic tree**: store subtree sizes in each node. That is how databases answer `OFFSET` and percentile queries cheaply on an index, and how leaderboards (for example a Redis sorted set, which uses a skip list with span counts) answer "what's the rank of this player?".

**At SDE-2 level, they expect you to:** write the early-stopping in-order walk quickly, state its O(h + k) cost, and, when asked about frequent updates, describe the subtree-size idea and code `kthSmallest` on top of it.

## The key idea

In-order (left, node, right) visits a BST in sorted order. Count visits and stop at the k-th.

```
        5              in-order: 2, 3, 4, 5, 6
       / \                       ^  ^  ^
      3   6                      1  2  3   ← k = 3 → answer 4
     / \
    2   4
```

For L3, store `size` (number of nodes in the subtree) in every node. At each node, compare k with the size of the left subtree:

```
leftSize = size(node.left)
k <= leftSize         → the answer is in the left subtree
k == leftSize + 1     → the answer is this node
k >  leftSize + 1     → go right with k -= leftSize + 1
```

One path from the root down, so O(h).

## How to recognise this pattern

- "BST" plus "k-th", "rank", "median", "sorted order" → in-order traversal.
- "Many queries on data that keeps changing" → augment the structure with counts (subtree sizes, Fenwick tree, segment tree).
- Other problems that use it: **BST Iterator** (the same explicit-stack walk, paused between calls), **Two Sum in a BST** (two iterators, one forward and one backward), **Count of Smaller Numbers After Self** (order statistics), **Find Median from Data Stream** (076, the heap version of the same goal).

## Approaches

**1. Brute force: collect and sort.** Traverse the tree, push every value, sort, return `values[k - 1]`. O(n log n) time, O(n) space. It ignores the BST property.

**2. Better: full in-order walk.** The in-order list is already sorted, so no sorting. O(n) time and O(n) space.

**3. Optimal for one query: stop after k visits.** Iterative in-order with an explicit stack. Going down to the smallest value costs h, then each further step is amortised O(1), so O(h + k) time and O(h) space.

```
stack = []; node = root
loop:
  while node: push node; node = node.left
  node = pop()
  k -= 1; if k == 0: return node.val
  node = node.right
```

**4. Optimal for many queries on a changing tree: subtree sizes.** O(h) per insert, delete and query. With a self-balancing tree (AVL, red-black, treap) h is O(log n) guaranteed.

**How to talk through it:** "Sorting ignores the BST. In-order is sorted, so I can count as I go and stop at k. That's O(h + k)." When asked about many queries and updates: "Then I'd store subtree sizes so each query is one root-to-leaf path. Every insert and delete updates the sizes along its path."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | kth smallest, with range checks | In-order walk, counting. Invalid `k` is a `RangeError`, not `undefined`. |
| L2 | O(h + k), 100k-deep trees | Iterative walk with an explicit stack; return as soon as the counter hits zero. `k > n` is only discovered at the end of the walk, which is fine because that case has to visit everything anyway. |
| L3 | inserts, deletes, fast queries | Each node stores `size`. Inserts and deletes adjust sizes along their path; queries steer by `size(left)`. |

### Why check for duplicates before inserting?

`insert` increments `size` on every node it passes. If the value turns out to be a duplicate halfway down, you would have to undo those increments. Checking with a quick `has` walk first costs another O(h) and keeps the code simple. The same applies to `delete`.

### Deleting a node with two children

Copy the **in-order successor** (smallest value in the right subtree) into the node, then delete the successor from the right subtree. The successor has no left child, so that second delete is the easy case. Every node on the path down loses exactly one descendant, so `size--` on the way down is correct.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function kthSmallest(root: TreeNode | null, k: number): number {
  if (!Number.isInteger(k) || k < 1) throw new RangeError(`k must be a positive integer, got ${k}`);
  const stack: TreeNode[] = [];
  let node = root;
  let remaining = k;
  while (node !== null || stack.length > 0) {
    while (node !== null) { stack.push(node); node = node.left; }
    const top = stack.pop()!;
    if (--remaining === 0) return top.val;   // stop early
    node = top.right;
  }
  throw new RangeError(`k = ${k} is larger than the number of nodes`);
}

// L3
kthSmallest(k: number): number {
  if (!Number.isInteger(k) || k < 1 || k > this.size) throw new RangeError(`k out of range: ${k}`);
  let n = this.root;
  let rest = k;
  while (n !== null) {
    const leftSize = sizeOf(n.left);
    if (rest <= leftSize) n = n.left;
    else if (rest === leftSize + 1) return n.val;
    else { rest -= leftSize + 1; n = n.right; }
  }
  throw new Error('unreachable: sizes are inconsistent');
}
```

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| `kthSmallest(root, k)` | O(h + k) | O(h) stack |
| `OrderStatisticTree.insert / delete / kthSmallest` | O(h) | O(1) extra (delete recurses O(h)) |
| `OrderStatisticTree` storage | | O(n), one extra integer per node |

h is O(log n) for random or balanced trees and O(n) for a chain.

## Common mistakes

1. **Sorting the values.** It works, but shows you didn't use the BST property.
2. **Building the full in-order array when k is small.** O(n) instead of O(h + k). The L2 performance test catches it.
3. **Off-by-one on k.** k is 1-indexed. Decrement first and compare with 0, or compare a visit counter with k, but be consistent.
4. **Returning `undefined` or `-1` for a bad k.** Callers can't tell that apart from a real value. Throw.
5. **Recursion without an early exit.** A recursive in-order that sets a variable at the k-th node but keeps walking is still O(n).
6. **L3: forgetting to update sizes** on the delete path, or bumping them for a duplicate insert. Every later query then goes wrong.
7. **L3: deleting a two-child node by splicing.** Replacing it with one child loses the other subtree. Use the successor.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| single node, small examples | The core behaviour and k at both ends. |
| negative and large values | No assumptions about value ranges. |
| RangeError cases | `k = 0`, `k > n`, non-integer k, empty tree (mistake 4). |
| 100 random BSTs vs sorted values | Every k on every tree, against a sort-based reference. |
| 20,000 small-k queries on 200,000 nodes | Only an early-stopping walk is fast enough (mistakes 2 and 5). |
| 100,000-deep left and right chains | Recursion overflows the stack; the explicit stack doesn't. |
| L3 insert, duplicates, size | `insert` returns false and leaves sizes alone for duplicates. |
| L3 delete cases | Leaf, one child and two children, including the root (mistake 7). |
| L3 2,000 random operations vs a set | Inserts, deletes and queries mixed, size checked after every step. |
| L3 50,000 inserts and queries | Queries are O(h), not O(n). |

## How to test

```bash
cd practice/dsa
npm test -- 062
npx vitest 062                  # watch mode
npx vitest run 062 -t "L2"      # one level
npm run test:solution -- 062
```

## Follow-up questions to expect

- **"What if the values are inserted in sorted order?"** The tree degenerates into a chain and every operation is O(n). Use a self-balancing tree (AVL, red-black) or a treap, and keep `size` updated during rotations: after a rotation, recompute `size = size(left) + size(right) + 1` for the two nodes involved, lower one first.
- **"Find the k-th largest instead."** Do a reverse in-order walk (right, node, left), or use `kthSmallest(n - k + 1)` when you know n.
- **"Return the rank of a value (how many values are smaller)."** Walk down from the root; every time you go right, add `size(left) + 1`. O(h). That is the inverse of `kthSmallest`.
- **"Could you use a different structure?"** A **Fenwick tree** (binary indexed tree) over a known value range gives O(log range) rank and select. A **skip list** with span counts is what Redis sorted sets use for `ZRANK` and `ZRANGE`. Heaps only give the minimum cheaply, not the k-th.
- **"Make it O(1) extra space for the one-off query."** Use Morris traversal: it threads the tree temporarily instead of using a stack, still stops after k visits, but must undo the threads it made, so stopping early needs care.
