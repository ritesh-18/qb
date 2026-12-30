# 053 · Diameter of Binary Tree: Solution and analysis

## Why interviewers ask this

- **It's the classic "return one thing, track another" problem.** Each node returns its **height** to its parent, but the answer (the diameter) is tracked on the side. That split, between what a recursive call returns and what you record globally, is the core skill behind harder tree problems such as Binary Tree Maximum Path Sum.
- **The obvious solution is quadratic.** Many candidates call a `height()` function at every node. It's correct, and on a skewed tree it's O(n²). The interviewer wants to see you notice that and fold both into one pass.
- **The trap is assuming the path goes through the root.** Good candidates draw a counter-example before coding.
- **It's real.** The diameter of a tree is the worst-case distance between two nodes: the longest network hop count in a tree-shaped network, or the longest chain in an org chart or dependency tree.

**At SDE-2 level, they expect you to:** reach the O(n) single-pass solution without hints, explain the edges-versus-nodes convention, and be able to reconstruct the actual path when asked.

## The key idea

Every path in a tree has exactly one **highest node**, where it "bends". At that node, the longest path that bends there goes down the deepest branch on the left and the deepest branch on the right:

```
            1
           /
          2          ◄── the longest path bends here
         / \
       10   20       length through 2 = height(left of 2) + height(right of 2)
       /     \                        = 3 + 3 = 6 edges
     11       21
     /         \
   12           22
```

So: compute every node's height bottom-up (children before parents). At each node, `height(left) + height(right)` is the longest path bending there. The diameter is the largest of these.

Heights are counted in **nodes** here (`height(null) = 0`, a leaf is 1). Then `height(left) + height(right)` is exactly the number of **edges** on the bent path, because each node on the left arm and right arm contributes the one edge above it.

## How to recognise this pattern

Clues that point to "post-order DFS: return one value, record another":

- The answer is about a **path anywhere in the tree**, not only from the root.
- Each candidate path has a "top" node, and the best path through that top depends on the best downward paths from its children.
- The brute force calls a helper (height, sum, count) from every node.

Other problems that use it: **Balanced Binary Tree (054)** (return height, record "unbalanced"), **Binary Tree Maximum Path Sum**, **Longest Univalue Path**, **Count Good Nodes (060)** for the top-down variant, **Diameter of an N-ary Tree**.

## Approaches

**1. Brute force: O(n²) on a chain, O(n log n) on a balanced tree.** At every node, compute both subtree heights from scratch.

```
diameter(node) = max( height(node.left) + height(node.right),
                      diameter(node.left), diameter(node.right) )
```

**2. One-pass post-order: O(n) time, O(h) stack.** Let the height function update a shared `best` as it goes.

```
best = 0
height(node):
  if node is null: return 0
  l = height(node.left); r = height(node.right)
  best = max(best, l + r)
  return 1 + max(l, r)
```

**3. The same, iteratively: O(n) time, O(n) space.** Produce a children-before-parents order (pre-order with a stack, then reverse it), and compute heights in that order into a `Map`. This is what passes L2.

**How to talk through it:** "The longest path has a highest node where it turns. At that node its length is left height plus right height. So I need every node's height, and I can get them all in one post-order pass, updating the best answer on the way. That's O(n) instead of calling height from every node, which is O(n²) on a skewed tree. Since a skewed tree can also be 100,000 deep, I'll do the post-order iteratively."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Diameter | At every node, `height(left) + height(right)` is a candidate. |
| L2 | O(n), no recursion | Children-first order from a reversed pre-order, heights stored in a `Map`. |
| L3 | The path itself | Also store, for each node, **which child** its height came from. Rebuild the path from the best bend node by following those pointers down each side. |

### Getting a children-first order without recursion

Pre-order with a stack visits a parent before its children. Reversing that list gives an order where every child comes before its parent, which is all a bottom-up computation needs. It isn't exactly post-order (the left/right order is swapped), but for heights that doesn't matter. The cost is an O(n) array, which is fine.

### Reconstructing the path (L3)

This is the general trick for "now return the actual answer, not just its size": whenever you choose the best option, **remember which option it was**. Here each node stores `down`, the child its height came from. At the best bend node, follow `down` from the left child to get the left arm, reverse it, add the bend node, then follow `down` from the right child.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function childrenFirst(root: TreeNode | null): TreeNode[] {
  const order: TreeNode[] = [];
  const stack: TreeNode[] = root ? [root] : [];
  while (stack.length > 0) {
    const node = stack.pop()!;
    order.push(node);
    if (node.left) stack.push(node.left);
    if (node.right) stack.push(node.right);
  }
  return order.reverse();              // every child now comes before its parent
}

// heights(): for each node in childrenFirst order
const l = node.left ? info.get(node.left)!.height : 0;
const r = node.right ? info.get(node.right)!.height : 0;
info.set(node, { height: 1 + Math.max(l, r), down: l >= r ? node.left : node.right });

// diameterPath(): rebuild from the best bend node
const walk = (start: TreeNode | null): number[] => {
  const vals: number[] = [];
  for (let cur = start; cur; cur = info.get(cur)!.down) vals.push(cur.val);
  return vals;
};
return [...walk(bend.left).reverse(), bend.val, ...walk(bend.right)];
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `diameterOfBinaryTree` | O(n) | O(n) for the order array and the height map (O(h) with recursion) |
| `diameterPath` | O(n) | O(n) |
| Brute force | O(n²) worst case | O(h) |

## Common mistakes

1. **Assuming the path passes through the root.** `height(root.left) + height(root.right)` fails when one side of the root is short.
2. **Off by one between edges and nodes.** With heights in nodes, `l + r` is edges. With heights in edges (`height(null) = -1`), it's `l + r + 2`. Pick one convention and say it out loud.
3. **Calling `height()` inside the diameter recursion.** Correct but O(n²) on a chain.
4. **Returning the diameter from the recursive function** instead of the height. The parent needs the height to compute its own candidate; the diameter is a side result.
5. **Recursion on a deep tree.** Stack overflow at around 10,000 levels.
6. **Path reconstruction that recomputes heights.** If you walk down "the taller child" by calling `height()` again at each step, you're back to O(n²). Store the choice while computing.
7. **Using a global variable that isn't reset** between calls (a module-level `let best`). The second call returns the first call's answer.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | The basic definition, in edges. |
| empty, single node, two nodes | Base cases and the edges convention (mistake 2). |
| longest path not through the root | Mistake 1. |
| negatives and duplicates | Values are irrelevant. |
| 300 random trees vs the brute force | Broad correctness; the reference recomputes heights everywhere. |
| 100,000-node chain | O(n) and no recursion (mistakes 3 and 5). |
| a "V" of two 50,000 chains | The bend is at the root and both arms are deep. |
| perfect tree of 262,143 nodes | Wide input, still linear. |
| deep "V" below a long path | The best path joins one arm of a deep V to the far top of the tree. |
| L3: valid path on examples and 200 random trees | The path really exists (consecutive values are parent and child), has no repeats, and has the maximum length. |
| L3: deep "V" | Path reconstruction is also iterative and linear (mistake 6). |

## How to test

```bash
cd practice/dsa
npm test -- 053
npx vitest 053                  # watch mode
npx vitest run 053 -t "L2"      # one level
npm run test:solution -- 053
```

## Follow-up questions to expect

- **"Now each edge has a weight. Longest weighted path?"** Same algorithm, with heights as sums of edge weights instead of counts. If weights can be negative, clamp a child's contribution at 0 (you can choose not to extend into a branch). That is exactly Binary Tree Maximum Path Sum.
- **"Diameter of a general tree (a graph with no cycles)?"** Two BFS runs: start anywhere, find the farthest node `a`; then BFS from `a` to find the farthest node `b`. The distance from `a` to `b` is the diameter. This works because the farthest node from any start is always an end of some longest path.
- **"N-ary tree?"** At each node keep the two largest child heights. The candidate is their sum.
- **"The tree keeps changing (nodes added). Keep the diameter up to date."** When you add a leaf, the new diameter is either the old one or a path from the new leaf to one of the current diameter's endpoints. With an LCA structure for distances, each insert costs O(log n). This comes up in competitive programming and network design.
- **"Why not just store the height on each node?"** You could, as a cached field, but then every insert or delete must update heights up to the root. That is what AVL trees do (054's follow-ups). For a one-off query, computing on the fly is simpler.
