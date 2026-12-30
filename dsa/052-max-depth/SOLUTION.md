# 052 · Maximum Depth of Binary Tree: Solution and analysis

## Why interviewers ask this

- **It's the smallest "combine answers from children" problem.** Depth of a node = 1 + the larger depth of its two children. Once you can write that, you can write diameter (053), balanced check (054) and path sums, which all compute the same height with something extra on the side.
- **It shows whether you think about the stack.** The recursive answer is one line. The real question is "what happens on a tree that's 100,000 deep?" A strong candidate brings this up before being asked.
- **The L3 twist catches careless code.** Minimum depth looks like "change `max` to `min`", and that version is wrong. Interviewers use it to see if you test your own code on a lopsided example.
- **It's real.** Depth limits appear in parsers (JSON and XML parsers cap nesting depth to stop stack-overflow attacks), in database B-tree height, and in React component trees.

**At SDE-2 level, they expect you to:** give the recursive and the BFS version, explain when each one uses less memory, and get `minDepth` right on the first try, including the one-child case.

## The key idea

Two equivalent ways to see depth:

```
 Bottom up (DFS):                  Level by level (BFS):
 depth(node) = 1 + max(            level 1:  [3]
   depth(node.left),               level 2:  [9, 20]
   depth(node.right))              level 3:  [15, 7]
 depth(null) = 0                   number of levels = 3
```

BFS also gives a neat answer for minimum depth: levels are visited in order of distance from the root, so the **first leaf** BFS meets is the closest one, and you can stop right there. DFS has to explore every branch to be sure.

## How to recognise this pattern

Clues that point to "height of a tree" or "process level by level":

- The problem asks about **depth, height, levels or the longest/shortest root-to-leaf path**.
- The answer at a node depends only on the answers at its children (bottom-up DFS).
- "Closest", "nearest" or "minimum number of steps" in a tree or graph means BFS, which reaches nearer things first.

Other problems that use it: **Diameter of Binary Tree (053)**, **Balanced Binary Tree (054)**, **Level Order Traversal (058)**, **Maximum Depth of an N-ary Tree**, **Rotting Oranges (096)** for the "BFS stops at the first hit" idea.

## Approaches

**1. Recursive DFS: O(n) time, O(h) stack.**

```
depth(node) = node == null ? 0 : 1 + max(depth(node.left), depth(node.right))
```

**2. Iterative DFS with (node, depth) pairs: O(n) time, O(h) space.** Push `(root, 1)`, pop, track the largest depth seen, push children with `depth + 1`.

**3. BFS, one level at a time: O(n) time, O(w) space** (`w` is the widest level). Count the levels. This is the reference solution, because the same loop gives `minDepth` with an early exit.

```
level = [root]; depth = 0
while level not empty:
  depth += 1
  level = all children of the nodes in level
return depth
```

**How to talk through it:** "The recursive version is one line and fine for balanced trees, which are only about log n deep. But I don't know the tree is balanced, and a chain of 100,000 nodes would blow the JavaScript stack. So I'll go level by level with a queue: count the levels, and that's the depth. Same O(n) time, and the memory is the widest level instead of the height."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Max depth | `1 + max(left, right)`, or count BFS levels. |
| L2 | 100,000-deep trees | No recursion. Process a level as an array and build the next one, so there's no queue `shift()` either. |
| L3 | Min depth, with early stop | BFS returns at the first leaf. Only nodes with **no** children are leaves. |

### DFS or BFS: which uses less memory?

DFS holds one root-to-node path: O(h). BFS holds one level: O(w). A perfect tree with a million nodes has h = 20 and w = 500,000, so DFS wins there. A chain has h = n and w = 1, so BFS wins. Neither is better for every tree. Saying this, rather than "BFS is better", is what makes the answer sound senior.

### Why the naive `minDepth` is wrong

```
 1
  \
   2      min(depth(null), depth(2)) + 1 = min(0, 1) + 1 = 1   ✗ (there's no leaf at depth 1)
```

The empty left side isn't a path to a leaf. When a node has only one child, the minimum must come from that child.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function maxDepth(root: TreeNode | null): number {
  if (!root) return 0;
  let level: TreeNode[] = [root];
  let depth = 0;
  while (level.length > 0) {
    depth++;
    const next: TreeNode[] = [];
    for (const node of level) {
      if (node.left) next.push(node.left);
      if (node.right) next.push(node.right);
    }
    level = next;
  }
  return depth;
}

export function minDepth(root: TreeNode | null): number {
  if (!root) return 0;
  let level: TreeNode[] = [root];
  let depth = 1;
  for (;;) {
    const next: TreeNode[] = [];
    for (const node of level) {
      if (!node.left && !node.right) return depth;   // first leaf BFS meets is the nearest
      if (node.left) next.push(node.left);
      if (node.right) next.push(node.right);
    }
    level = next;
    depth++;
  }
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `maxDepth` | O(n) | O(w), the widest level |
| `minDepth` | O(n) worst case; stops after the level holding the nearest leaf | O(w) |
| Recursive versions | O(n) | O(h) call stack, which fails for h above roughly 10,000 in Node |

## Common mistakes

1. **Counting edges instead of nodes.** The problem defines depth in nodes, so a single node is 1, not 0. Ask if it isn't stated.
2. **`minDepth` as "max with min swapped"**, which returns 1 for `[1, null, 2]`. See the diagram above.
3. **Using `queue.shift()` in a loop.** On a JavaScript array, `shift` may move every remaining element, making BFS O(n²) in the worst case. Use a head index or process whole levels as arrays.
4. **Recursion on unbalanced input**, which throws `RangeError: Maximum call stack size exceeded` on a long chain.
5. **Returning `-1` or `1` for an empty tree.** It's `0`.
6. **In BFS, incrementing depth per node instead of per level.** Snapshot the level size (or build a separate `next` array) so the counter moves once per level.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | The basic definition, in nodes. |
| empty and single node | Mistakes 1 and 5. |
| deepest leaf off the leftmost path | Code that only follows `left` pointers fails. |
| duplicates and negatives | Values are irrelevant. |
| 300 random trees vs a recursive reference | Broad correctness on odd shapes. |
| 100,000-node left and right chains | No recursion (mistake 4); BFS must be linear. |
| perfect tree of 262,143 nodes | Wide levels: a quadratic queue would be slow (mistake 3). |
| deep chain under a bushy tree | Depth is the max over all leaves, not just "typical" ones. |
| min depth, one-child nodes | Mistake 2. |
| 300 random trees for min depth | Broad correctness for L3. |
| shallow leaf beside a 100,000-node chain | Early exit: BFS stops at depth 2 and never walks the chain. |

## How to test

```bash
cd practice/dsa
npm test -- 052
npx vitest 052                  # watch mode
npx vitest run 052 -t "L2"      # one level
npm run test:solution -- 052
```

## Follow-up questions to expect

- **"Which is better here, DFS or BFS?"** It depends on the shape: DFS uses O(h) memory, BFS uses O(w). For max depth both must visit every node. For min depth BFS can stop early, so it's usually the better choice.
- **"Maximum depth of an N-ary tree?"** Same BFS, but loop over `node.children` instead of `left` and `right`. Same complexity.
- **"The tree is a file system with millions of directories. How deep does it go?"** BFS or DFS over directory listings, with an explicit stack, because real file trees can be very deep (and can contain symlink cycles, so track visited inodes). Commands like `find -maxdepth` exist for the same reason.
- **"The tree is stored in a database as (id, parent_id) rows."** Use a recursive SQL query (`WITH RECURSIVE`) that carries a depth column, or compute depth once on insert (`depth = parent.depth + 1`) and store it, so reading the maximum is a single indexed query.
- **"Why do parsers limit nesting depth?"** A recursive-descent parser recurses once per nesting level. An attacker can send `[[[[...]]]]` a million levels deep and crash it with a stack overflow. Capping depth, or parsing iteratively, prevents that. This is the same problem as L2.
