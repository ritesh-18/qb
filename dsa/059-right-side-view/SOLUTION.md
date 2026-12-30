# 059 · Binary Tree Right Side View: Solution and analysis

## Why interviewers ask this

- **It checks that you really think in levels.** The common wrong answer is "follow the right pointers down". That misses nodes in a deeper left subtree. Interviewers draw exactly that tree to see if you catch it.
- **There are two clean answers** (BFS, take the last node per level; or DFS visiting right first, take the first node at each new depth). Being able to give both, and say which uses less memory for which shape, is the SDE-2 signal.
- **Vertical order is a common follow-up** that adds a second coordinate (the column) and a precise tie-breaking rule. It tests whether you read the ordering rule carefully and pick a traversal that gives it for free.
- **It's real.** Tree and graph UIs (org charts, file trees, dependency graphs) lay nodes out in rows and columns using exactly these coordinates, and "what's visible from one side" is a simplified version of visibility problems in rendering.

**At SDE-2 level, they expect you to:** solve L1 with BFS or DFS without hints, reason about the deeper-left-subtree case, and explain why BFS order already satisfies vertical order's tie-breaking rule.

## The key idea

The right side view is **the last node of every level**:

```
 level 0: [1]        → 1
 level 1: [2, 3]     → 3
 level 2: [5, 4]     → 4
```

So it's Level Order Traversal (058) keeping only one value per level. Equivalently, do a DFS that visits **right before left**: the first node you reach at each new depth is the rightmost one at that depth.

For vertical order, attach a column to each node (`left = col - 1`, `right = col + 1`) and bucket nodes by column. If you visit nodes in **BFS order**, you already visit them top to bottom, and left to right within a row. Appending to each bucket in visit order then satisfies the ordering rule with no sorting at all.

## How to recognise this pattern

Clues that point to "BFS, keep something per level" or "BFS with coordinates":

- "From the right/left/top/bottom", "visible", "first/last on each level".
- The output is grouped by depth or by column.
- An ordering rule like "top to bottom, then left to right", which is exactly BFS order.

Other problems that use it: **Level Order Traversal (058)**, **Left View / Top View / Bottom View of a Binary Tree**, **Vertical Order Traversal** (LeetCode 987, which sorts ties by value instead), **Maximum Width of Binary Tree** (uses position indices per level), **Largest Value in Each Tree Row**.

## Approaches

**1. Follow right pointers: wrong.** Fails when the left subtree is deeper.

**2. BFS, last node per level: O(n) time, O(w) space.** The reference solution.

```
level = [root]
while level not empty:
  view.push(last node of level)
  level = children of level, left to right
```

**3. DFS, right child first: O(n) time, O(h) space.**

```
visit(node, depth):
  if node is null: return
  if depth == view.length: view.push(node.val)   // first node at this depth
  visit(node.right, depth + 1); visit(node.left, depth + 1)
```

With an explicit stack it handles deep trees too. It uses less memory than BFS on bushy trees.

**How to talk through it:** "Just going right misses deeper nodes on the left, so I need one node per level: the last one. BFS by level gives me that directly. Alternatively a DFS that goes right first records the first node it meets at each depth. BFS memory is the widest level; DFS memory is the height. I'll use BFS, iteratively, so deep trees are fine."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Right side view | Last node of each BFS level. |
| L2 | Deep and wide trees | Per-level arrays, no recursion, no `shift()`. |
| L3 | Vertical order | BFS carrying a column. Bucket by column in a `Map`, track min and max column, output from min to max. BFS order gives the tie-break for free. |

### Why the columns are contiguous

Each child's column is its parent's ±1, and the root is column 0. So if columns −3 and 2 exist, every column in between does too: the path from the root to the node at −3 passes through −1 and −2. That's why the solution can loop from `minCol` to `maxCol` without checking for gaps, instead of sorting the map's keys (which would add O(c log c)).

### DFS for vertical order is a trap

A DFS visits a deep node in the left subtree before a shallow node in the right subtree. If both land in the same column, a DFS that appends in visit order puts them in the wrong order. You'd have to record `(row, sequence)` and sort each column. BFS avoids this entirely.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function rightSideView(root: TreeNode | null): number[] {
  const view: number[] = [];
  let level: TreeNode[] = root ? [root] : [];
  while (level.length > 0) {
    view.push(level[level.length - 1]!.val);      // rightmost on this level
    const next: TreeNode[] = [];
    for (const node of level) {
      if (node.left) next.push(node.left);
      if (node.right) next.push(node.right);
    }
    level = next;
  }
  return view;
}

// verticalOrder: BFS with a head index over [node, column] pairs
const [node, col] = queue[head]!;
let list = columns.get(col);
if (!list) { list = []; columns.set(col, list); }
list.push(node.val);                     // BFS order = top to bottom, then left to right
minCol = Math.min(minCol, col);
maxCol = Math.max(maxCol, col);
if (node.left) queue.push([node.left, col - 1]);
if (node.right) queue.push([node.right, col + 1]);
// then: for (let c = minCol; c <= maxCol; c++) result.push(columns.get(c)!)
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `rightSideView` (BFS) | O(n) | O(w) |
| `rightSideView` (DFS) | O(n) | O(h) |
| `verticalOrder` | O(n) | O(n) for the queue and the buckets |

## Common mistakes

1. **Only following `right` pointers.** Misses deeper nodes on the left.
2. **Taking the first node per level** (that's the left side view).
3. **DFS visiting left before right and taking the first node per depth.** Also the left view. Visit right first, or overwrite with the last node seen.
4. **Vertical order with DFS** appending in visit order: wrong order inside a column when depths differ.
5. **Sorting columns or values when BFS order already gives the answer**, which is unnecessary work and can break the tie-break if the sort isn't stable or sorts by value.
6. **Using an array indexed by column**: columns can be negative. Use a `Map`, or offset by the minimum column.
7. **Recursion on deep trees.**

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | The basic view. |
| deeper left subtree | Mistake 1. |
| empty, single node, right chain | Base cases. |
| duplicates and negatives | Values are copied as they are. |
| 300 random trees vs a DFS reference | Broad correctness. |
| 100,000-node left chain | Every node is visible; no recursion. |
| perfect tree of 262,143 nodes | The view is exactly the right edge: 1, 3, 7, 15, ... |
| shallow right side, deep left side | The left subtree takes over after level 1. |
| 100,000-node random tree | Checked against an independent right-first DFS. |
| L3 classic examples | Columns and the left-to-right tie-break. |
| L3 mixed depths in a column | Top to bottom beats subtree order (mistake 4). |
| L3 empty and single | Base cases. |
| L3 300 random trees vs a sort-based reference | Broad correctness of the ordering rule. |
| L3 100,000-node left chain | Negative columns (mistake 6) and no recursion. |

## How to test

```bash
cd practice/dsa
npm test -- 059
npx vitest 059                  # watch mode
npx vitest run 059 -t "L2"      # one level
npm run test:solution -- 059
```

## Follow-up questions to expect

- **"Left view? Top view? Bottom view?"** Left view: first node per level. Top view: the first node BFS reaches in each column. Bottom view: the last node BFS reaches in each column. All are the same BFS with a different "keep" rule.
- **"BFS or DFS: which uses less memory?"** BFS holds a level (O(w)); DFS holds a path (O(h)). For a perfect tree w is about n/2 and h is log n, so DFS wins; for a chain it's the opposite. If memory matters, pick based on the expected shape.
- **"What if ties in vertical order must be sorted by value?"** That's LeetCode 987. Collect `(col, row, val)` and sort by all three, O(n log n). BFS order alone no longer settles ties.
- **"How would you draw this tree on screen without overlapping nodes?"** Using columns as x-coordinates fails, because subtrees can overlap in the same column. Layout algorithms such as Reingold-Tilford compute each subtree's outline and shift siblings apart just enough. Columns are a quick approximation.
- **"The tree updates often and you need the view after each change."** Keep, for each depth, a count of nodes and an ordered structure of their horizontal positions. Inserting a leaf only affects its own depth. In practice, unless the tree is huge, recomputing in O(n) is simpler and fast enough.
