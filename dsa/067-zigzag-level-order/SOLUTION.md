# 067 · Binary Tree Zigzag Level Order Traversal: Solution and analysis

## Why interviewers ask this

- **It checks that you can do BFS level by level**, which is the basis of many tree and graph questions: right side view, level averages, minimum depth, connecting next pointers, shortest paths in unweighted graphs.
- **The zigzag twist tests whether you change the right thing.** Many candidates try to change the order in which children are enqueued, which gets confusing and buggy. The clean answer keeps the BFS exactly the same and only changes where each value is **written**.
- **It hides a performance trap.** `unshift` and `shift` on JavaScript arrays look O(1) and are not. Interviewers at companies that care about performance (Bloomberg, trading firms) like to ask "what's the cost of that line?".

**At SDE-2 level, they expect you to:** write a level-by-level BFS from memory, add the zigzag in a clean way, state O(n) time and O(width) space, and point out the cost of `unshift`, `shift` or `reverse` if asked.

## The key idea

Do a normal BFS one level at a time: take the whole current level, collect its children (always left then right) into the next level. Only the output position changes:

```
level width w, i = position in BFS order (left to right)
left-to-right level:  values[i] = node.val
right-to-left level:  values[w - 1 - i] = node.val
```

```
        1                 level 0 (L→R): [1]
       / \
      2   3               level 1 (R→L): BFS order 2, 3 → written at positions 1, 0 → [3, 2]
     / \   \
    4   5   6             level 2 (L→R): [4, 5, 6]
```

Because the next level is always built left to right, the zigzag can't "leak" into the structure of later levels.

## How to recognise this pattern

- Anything per **level** or per **depth**: "level order", "each row", "right side view", "average of each level", "largest value in each row" → BFS with a loop over the current level's size.
- "Alternate direction" → keep BFS order, flip where you write (or reverse odd levels).
- Related problems: **Binary Tree Level Order Traversal**, **Right Side View**, **Populating Next Right Pointers**, **Vertical Order Traversal** (070), **N-ary Tree Level Order**.

## Approaches

**1. Brute force: DFS by depth, then reverse.** Recursively collect values into `levels[depth]`, then reverse every odd level. O(n) time, but recursion depth equals tree height, so it overflows on a 100,000-deep chain. (The test file uses this as its reference on random trees.)

**2. BFS with `unshift` on odd levels.** Correct and short, but `unshift` moves every existing element, so a level of width w costs O(w²). On the 300,000-node complete tree that is billions of moves.

**3. BFS with `reverse` on odd levels.** O(w) per level, O(n) total. Perfectly acceptable; mention it.

**4. BFS writing by index (the reference).** Same O(n), no extra pass. Also possible: a **double-ended queue**, popping from the front and pushing children to the back on one level and the reverse on the next. That works but is easy to get wrong because the child order must also flip.

**How to talk through it:** "Normal level-order BFS. For odd levels I'll write each value at `width - 1 - i` instead of `i`, so I don't reorder anything." If they ask about the deque approach, explain it but note that it's more error-prone for the same complexity.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Zigzag on a binary tree | Level-by-level BFS; flip the write index on odd levels. |
| L2 | O(n) on very wide and very deep trees | Avoid `unshift` and `shift`: build `next` as a new array and swap. BFS is naturally iterative, so depth isn't a problem. |
| L3 | N-ary trees | One generic helper `zigzag(root, childrenOf)`. Binary trees pass `[left, right]` (nulls skipped), N-ary trees pass `children`. |

### Why `level = next` instead of one queue with `shift()`?

Two arrays per level make the level boundary obvious (no "remember the size before the loop" trick) and avoid `shift()`, which V8 may implement as an O(n) move on large arrays. A single array with a read index (`head++`) is equally fast; pick whichever you can write without bugs.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function zigzag<T extends { val: number }>(root: T | null, childrenOf: (n: T) => Iterable<T | null>): number[][] {
  const result: number[][] = [];
  if (root === null) return result;
  let level: T[] = [root];
  let leftToRight = true;
  while (level.length > 0) {
    const width = level.length;
    const values = new Array<number>(width);
    const next: T[] = [];
    for (let i = 0; i < width; i++) {
      const node = level[i]!;
      values[leftToRight ? i : width - 1 - i] = node.val;
      for (const c of childrenOf(node)) if (c !== null) next.push(c);
    }
    result.push(values);
    level = next;
    leftToRight = !leftToRight;
  }
  return result;
}

export const zigzagLevelOrder = (root: TreeNode | null) => zigzag(root, (n) => [n.left, n.right]);
export const zigzagNary = (root: NaryNode | null) => zigzag(root, (n) => n.children);
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `zigzagLevelOrder` | O(n) | O(w) working space, where w is the widest level (up to about n/2), plus the O(n) output |
| `zigzagNary` | O(n) | O(w) plus output |

## Common mistakes

1. **Flipping the order children are enqueued** instead of the output order. It's easy to get the third level wrong this way.
2. **`unshift` for reversed levels.** O(w²) per wide level.
3. **`queue.shift()` in a hot loop.** Can be O(n) per call on large arrays; use a read index or two arrays.
4. **Toggling direction inside the inner loop** instead of once per level.
5. **Pushing `null` children** and then writing `null` into the output, or crashing on `null.val`.
6. **Recursive DFS on a deep tree.** It overflows the call stack on a 100,000-deep chain.
7. **Mutating the tree** (for example swapping children on odd levels to get the order). The caller's tree must stay unchanged.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| empty tree and single node | Base cases. |
| standard example | Core behaviour. |
| complete tree of 15 | Direction alternates correctly over four levels (mistakes 1 and 4). |
| gaps and lopsided trees | Missing children are skipped (mistake 5). |
| duplicate values | No de-duplication by value. |
| 300 random trees vs brute force | DFS-and-reverse reference in the test file. |
| 300,000-node complete tree under 1.5 s | Wide levels (mistakes 2 and 3). |
| 100,000-deep chain | No recursion (mistake 6). |
| random 50,000-node tree vs reference | A big random shape. |
| does not modify the tree | Mistake 7. |
| L3 small example, random trees, 200,000 children | The generic version, including a very wide level. |

## How to test

```bash
cd practice/dsa
npm test -- 067
npx vitest 067                  # watch mode
npx vitest run 067 -t "L2"      # one level
npm run test:solution -- 067
```

## Follow-up questions to expect

- **"Do it with DFS."** Pass the depth down; append to `levels[depth]` on even levels and prepend on odd ones, or append always and reverse odd levels at the end. Same O(n), but O(h) recursion depth.
- **"Return the right side view."** Same BFS; take the last node of each level. Or DFS visiting the right child first and record the first node you see at each new depth.
- **"Stream the output instead of building all levels."** Make it a generator that `yield`s each level's array as soon as it's built. Memory is then O(width) instead of O(n) for the output.
- **"Memory for a very wide tree?"** BFS holds a full level, up to about n/2 nodes in a complete tree. DFS holds only O(h). If width is the problem and you need levels, iterative deepening (DFS limited to depth d, for d = 0, 1, 2, …) uses O(h) memory at the cost of extra time.
- **"Where does level-order traversal show up in real systems?"** Breadth-first crawling (web crawlers limit depth from a seed page), org-chart rendering, the "degrees of separation" feature on social networks, and rolling out config changes tier by tier.
