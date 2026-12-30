# 070 · Vertical Order Traversal of a Binary Tree: Solution and analysis

## Why interviewers ask this

- **It checks whether you can attach coordinates to a traversal** and group by them. That's a step beyond plain BFS or DFS, and it's the same idea behind grouping events by time bucket or map tiles by grid cell.
- **The ordering rules are subtle on purpose.** "Top to bottom, then left to right" is exactly what BFS gives you, while DFS gets it wrong for nodes at different depths. Interviewers at Meta ask this a lot because candidates who pick DFS without thinking produce answers that look right on small examples.
- **There are two versions** (BFS order for ties, or value order for ties), and a good candidate asks which one is wanted before coding. Asking clarifying questions is part of what's being assessed.

**At SDE-2 level, they expect you to:** ask about the tie rule, choose BFS and explain why, code it with a map from column to list in about 15 minutes, and know how to get O(n) by tracking the column range instead of sorting the keys.

## The key idea

Run BFS carrying `(node, column)`. Append each value to the list for its column. Track the smallest and largest column seen. At the end, read the columns from `minCol` to `maxCol`.

```
BFS order:  3(0)  9(-1)  8(1)  4(-2)  0(0)  1(0)  7(2)

col -2: [4]
col -1: [9]
col  0: [3, 0, 1]     ← 3 first (row 0), then 0 and 1 in BFS order (row 2, left to right)
col  1: [8]
col  2: [7]
```

BFS visits row by row, and within a row from left to right, so appending in BFS order is already the required order. Columns form a contiguous range (a child's column differs from its parent's by exactly 1), so no sorting of keys is needed.

For L3, nodes in the same row and column must be sorted by value. Collect `(row, value)` per column and sort each column by row, then value. That's O(n log n).

## How to recognise this pattern

- "Group nodes by horizontal distance / column / diagonal / depth" → carry a coordinate in the traversal and use a hash map keyed by it.
- "Order top to bottom" → BFS, because BFS visits nodes in order of depth.
- Related problems: **Top View** and **Bottom View** of a binary tree (first or last node per column), **Diagonal Traversal** (key = column − row, or count of left turns), **Binary Tree Right Side View**, **Zigzag Level Order** (067).

## Approaches

**1. Brute force: collect and sort.** DFS to collect `(col, row, position, val)` for every node, then sort by column, row and position, and group. O(n log n). Correct if you track the position within the row; without it, DFS order breaks ties wrongly.

**2. Better: BFS with a map, then sort the keys.** `Map<col, number[]>` filled in BFS order, then `[...map.keys()].sort()`. O(n + c log c) for c columns.

**3. Optimal: BFS with a map and a column range.** Track `minCol` and `maxCol`, then loop from one to the other. O(n) time and space.

```
queue ← [(root, 0)]; minCol = maxCol = 0
for each (node, col) in BFS order:
  map[col].push(node.val); update minCol, maxCol
  enqueue (left, col-1), (right, col+1)
return [map[c] for c in minCol..maxCol]
```

You can even use an array with an offset (`col - minCol` after a first pass, or by sizing it to 2·height) to avoid the hash map.

**How to talk through it:** "I'll ask first: for nodes in the same row and column, left to right or by value?" Then: "Top to bottom means BFS. I'll carry the column, push into a map, and track the column range so I don't need to sort."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Vertical order, ties left to right | BFS carrying the column; the visit order is already correct. |
| L2 | O(n), 100k-deep and 100k-wide trees | BFS is iterative. A read pointer (`for h …`) instead of `shift()`. A column range instead of sorting keys. |
| L3 | Ties sorted by value | Same BFS, store `(row, val)` per column, sort each column by row then value. |

### Why not DFS for L1?

DFS (preorder) visits the whole left subtree before the right one. A node deep in the left subtree can be in the same column as a node high in the right subtree; DFS would list the deep node first. The test "orders by row, not by DFS visit order" catches this: node 4 (row 3, column 1, deep in the left subtree) must come after node 5 (row 1, column 1). DFS works only if you also record the row and the left-to-right position and sort afterwards.

### Why does L3 need a sort at all?

Within one row and column, the values can arrive in any order; the rule wants them ascending. Only nodes that share both a row and a column need sorting, so in practice the groups are tiny, but in the worst case it's O(n log n).

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function bfs(root: TreeNode | null, visit: (e: Entry) => void): { minCol: number; maxCol: number } {
  let minCol = 0, maxCol = 0;
  if (root === null) return { minCol, maxCol: -1 };
  const nodes: TreeNode[] = [root];
  const cols: number[] = [0];
  const rows: number[] = [0];
  for (let h = 0; h < nodes.length; h++) {          // read pointer instead of shift()
    const n = nodes[h]!, c = cols[h]!, r = rows[h]!;
    if (c < minCol) minCol = c;
    if (c > maxCol) maxCol = c;
    visit({ col: c, row: r, val: n.val });
    if (n.left) { nodes.push(n.left); cols.push(c - 1); rows.push(r + 1); }
    if (n.right) { nodes.push(n.right); cols.push(c + 1); rows.push(r + 1); }
  }
  return { minCol, maxCol };
}

export function verticalOrder(root: TreeNode | null): number[][] {
  const byCol = new Map<number, number[]>();
  const { minCol, maxCol } = bfs(root, ({ col, val }) => {
    const list = byCol.get(col);
    if (list) list.push(val); else byCol.set(col, [val]);
  });
  const result: number[][] = [];
  for (let c = minCol; c <= maxCol; c++) result.push(byCol.get(c)!);
  return result;
}

// L3: same BFS, then per column:
list.sort((a, b) => a.row - b.row || a.val - b.val);
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `verticalOrder` | O(n) | O(n) |
| `verticalTraversal` | O(n log n) worst case | O(n) |

## Common mistakes

1. **Using DFS and appending in visit order.** Deep left nodes come before high right nodes in the same column.
2. **Not asking which tie rule is wanted.** The two versions give different answers for the same tree.
3. **Sorting the whole column by value** in L3, ignoring rows. Row order comes first; value only breaks ties within a row.
4. **`queue.shift()` on a large queue.** Can be O(n) per call; use a read index.
5. **Recursive DFS on a deep tree.** A 100,000-deep comb overflows the call stack.
6. **Scanning all nodes once per column** (for c in minCol..maxCol, filter nodes): O(n · c), which is O(n²) on the comb.
7. **Comparator overflow habits from other languages.** `a.val - b.val` is fine for JavaScript numbers in the safe range, but in Java or C++ with 32-bit integers it can overflow; use a proper compare there.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| empty tree, single node | Base cases. |
| standard example | Core behaviour. |
| same row and column, left to right | The L1 tie rule (`0` before `1`). |
| orders by row, not DFS order | Catches mistake 1. |
| 300 random trees vs brute force | Sort-based reference that tracks row and position. |
| 100,000-deep comb with 100,001 columns, under 1.5 s | Mistakes 4, 5 and 6. |
| 100,000-deep left chain | Columns that only go negative. |
| complete tree of 200,000 nodes | Many nodes per column; nothing lost. |
| random 20,000-node tree vs reference | A big random case. |
| L3 value tie-break, row before value | Mistake 3, and the difference from L1. |
| L3 negatives and duplicates | Sorting numbers numerically, not as strings. |
| L3 300 random trees and a deep comb | Against a sort-based reference; no recursion. |

## How to test

```bash
cd practice/dsa
npm test -- 070
npx vitest 070                  # watch mode
npx vitest run 070 -t "L2"      # one level
npm run test:solution -- 070
```

## Follow-up questions to expect

- **"Top view / bottom view?"** Same BFS. Top view keeps the **first** value seen in each column; bottom view keeps the **last**. O(n).
- **"Do it without a hash map."** First compute the column range (one DFS or BFS), then allocate an array of `maxCol - minCol + 1` lists and index with `col - minCol`. Or bound the range by the tree's height.
- **"Can you do it with DFS?"** Yes, if you record `(row, position)` for each node and sort each column afterwards. You lose the O(n) property, and recursion depth becomes a concern, so BFS is the better default.
- **"The tree is huge and stored across machines."** Each machine processes its subtrees and emits `(column, row, position, value)` records with absolute coordinates (computed from the subtree root's coordinates). Then a distributed group-by on column, sorting within each group by row and position. It's a map-reduce over coordinates.
- **"What about diagonal order?"** Use `column - row` as the key (or count left turns): nodes on the same down-right diagonal share it. Same BFS-and-group structure.
