# 058 · Binary Tree Level Order Traversal: Solution and analysis

## Why interviewers ask this

- **It's the template for BFS.** Right Side View (059), minimum depth (052 L3), level averages, "connect next pointers" and shortest paths in grids (Rotting Oranges, 096) are all this loop with one line changed. Interviewers want to see the "process one whole level, then the next" structure, because that's what most follow-ups need.
- **It tests knowledge of the language's data structures.** In JavaScript, a queue built on `Array.shift()` can be slow. Knowing that, and using a head index or per-level arrays, signals real experience.
- **It's real.** Rendering an org chart by rank, showing a file tree one depth at a time, crawling a website to depth N, and finding "friends of friends" in a social graph are all level-by-level BFS.

**At SDE-2 level, they expect you to:** write the BFS with level grouping in about five minutes, explain DFS-with-depth as an alternative, and handle zigzag without restructuring the traversal.

## The key idea

BFS visits nodes in order of distance from the root. To group them by level, process the queue **one level at a time**: everything currently in the queue is exactly one level.

```
 level = [3]          values [3]          next = [9, 20]
 level = [9, 20]      values [9, 20]      next = [15, 7]
 level = [15, 7]      values [15, 7]      next = []        → done
```

Because children are added left to right, and the level itself is processed left to right, each level comes out left to right across different parents.

## How to recognise this pattern

Clues that point to BFS by levels:

- The output is **grouped by depth** (per-level lists, averages, maxima, the first or last node per level).
- "Shortest", "minimum number of steps", "nearest" in an unweighted tree or graph.
- "Connect nodes on the same level" or anything about neighbours across a level.

Other problems that use it: **Right Side View (059)**, **Minimum Depth (052 L3)**, **Average of Levels**, **Populating Next Right Pointers**, **Rotting Oranges (096)**, **Word Ladder**.

## Approaches

**1. DFS with a depth parameter: O(n) time, O(h) stack.** Push each value into `result[depth]`. Pre-order visits left before right, so each level is still left to right. Correct, but recursive.

**2. BFS with a single queue and a level-size snapshot: O(n) time, O(w) space.**

```
queue = [root]; head = 0
while head < queue.length:
  size = queue.length - head        // the whole current level
  values = []
  repeat size times:
    node = queue[head++]
    values.push(node.val); push its children onto queue
  result.push(values)
```

**3. BFS with an array per level: O(n) time, O(w) space.** Build `next` from `level`, then swap. No head index, no `shift()`. The reference solution uses this.

**How to talk through it:** "This is BFS, but I need to know where each level ends. If I snapshot the queue size at the start of a level, exactly that many nodes belong to it. Or, simpler, I keep the current level as an array and build the next one. In JavaScript I'll avoid `queue.shift()`, which may move every element, and that would make the whole thing quadratic on a wide tree."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Group values by level | BFS one level at a time. |
| L2 | Very deep and very wide trees | No recursion. Per-level arrays, so every operation is O(1) amortised. |
| L3 | Zigzag | Traverse normally and **reverse every other level's values**. Don't change the order you push children. |

### Zigzag: reverse the output, not the traversal

A common approach alternates between pushing right-then-left and left-then-right, often with two stacks. It works, but it's easy to get wrong, because changing the push order changes the next level's order too. Reversing the values list of odd levels is O(level size), so it adds O(n) in total, and the traversal stays the same simple loop. If you want to avoid the reverse, fill the level array from the end: `values[size - 1 - i] = node.val`.

### What `shift()` costs

A JavaScript array is a contiguous block. Removing the first element means every other element moves one slot to the left. V8 sometimes optimises this, but you can't rely on it, so in an interview treat `shift()` as O(n). With a 131,072-node level, a `shift()`-based queue could do billions of element moves. A head index (`queue[head++]`) or per-level arrays make each step O(1).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function levelOrder(root: TreeNode | null): number[][] {
  const result: number[][] = [];
  let level: TreeNode[] = root ? [root] : [];
  while (level.length > 0) {
    const values: number[] = [];
    const next: TreeNode[] = [];
    for (const node of level) {
      values.push(node.val);
      if (node.left) next.push(node.left);
      if (node.right) next.push(node.right);
    }
    result.push(values);
    level = next;
  }
  return result;
}

export function zigzagLevelOrder(root: TreeNode | null): number[][] {
  const levels = levelOrder(root);
  for (let i = 1; i < levels.length; i += 2) levels[i]!.reverse();
  return levels;
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `levelOrder` | O(n) | O(w) working space, plus O(n) for the output |
| `zigzagLevelOrder` | O(n) (each value is reversed at most once) | Same |
| DFS with depth | O(n) | O(h) call stack |

## Common mistakes

1. **Using `queue.length` as the loop bound while pushing to the same queue.** The level never ends. Snapshot the size first, or use separate arrays.
2. **`queue.shift()` on large levels**, which can make BFS quadratic.
3. **Pushing `null` children** into the queue and then reading `.val` from them.
4. **Returning `[[]]` for an empty tree** instead of `[]`.
5. **Zigzag by swapping the child push order**, which scrambles the following level. Reverse the output instead.
6. **Recursive DFS on a 100,000-deep chain.** Correct output, but it overflows the stack.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | Basic grouping. |
| empty and single node | Mistake 4. |
| left to right across parents | Level order isn't "per parent"; neighbours from different subtrees must come out in order. |
| duplicates, negatives, large values | Values are copied as they are. |
| 300 random trees vs DFS-with-depth reference | Broad correctness. |
| 100,000-node chain | 100,000 levels, no recursion (mistake 6). |
| perfect tree of 262,143 nodes | A level of 131,072 nodes: a quadratic queue would be slow (mistake 2). |
| 100,000-node random tree | Level sizes checked against an independent stack-based count. |
| "broom" shape | A deep handle followed by a wide level. |
| L3 classic and perfect tree | The direction alternates per level. |
| L3 empty and single | Base cases. |
| L3 300 random trees | Odd levels are exactly the reverse of normal level order (mistake 5). |
| L3 100,000-node chain | Zigzag is also iterative. |

## How to test

```bash
cd practice/dsa
npm test -- 058
npx vitest 058                  # watch mode
npx vitest run 058 -t "L2"      # one level
npm run test:solution -- 058
```

## Follow-up questions to expect

- **"Return the levels bottom-up."** Build top-down and reverse the outer array at the end. Inserting at the front of the result on each level is O(levels²) in JavaScript.
- **"The tree is too big for memory, stored as rows (id, parent_id) in a database."** Run BFS as a series of queries: fetch the root, then `SELECT ... WHERE parent_id IN (ids of current level)` for each level. That's one round trip per level instead of per node. A recursive SQL query (`WITH RECURSIVE`) carrying a depth column does the same in one statement.
- **"Stream the levels instead of returning everything."** Turn the function into a generator that `yield`s each level as soon as it's complete. Memory then holds only the current and next level, which matters for a crawler or a huge file tree.
- **"Level order of an N-ary tree, or a graph?"** Loop over `node.children`. For a graph, also keep a `visited` set, because a node can be reached from several parents; without it you'd visit nodes more than once, or loop forever on a cycle.
- **"Why does a web crawler use BFS rather than DFS?"** BFS reaches pages close to the start first, which are usually the most important, and lets you stop cleanly at a depth limit. DFS can wander deep into one site (a calendar with infinite "next month" links, for example) and never come back.
