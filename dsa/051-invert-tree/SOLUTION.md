# 051 · Invert Binary Tree: Solution and analysis

## Why interviewers ask this

- **It checks that you can walk a tree at all.** Inverting needs one visit per node and one swap per visit. If you can't write that in five minutes, the interviewer knows the harder tree questions will go badly. It's often the first question in a phone screen, followed by something like diameter or LCA.
- **It's a gateway to the follow-ups.** "Do it without recursion", "don't change the input" and "is this tree symmetric?" all use the same walk with a small twist. The interviewer watches whether you reuse the idea or start over.
- **Mirroring is real.** Layout engines flip a component tree for right-to-left languages (Arabic, Hebrew), and image and game code mirrors scene graphs. Comparing a structure with its mirror is the same check as the symmetric-tree question.

**At SDE-2 level, they expect you to:** write the recursive version in two minutes, say straight away that recursion depth equals tree height, convert it to an explicit stack without fuss, and know the difference between changing the input and returning a copy.

## The key idea

Mirroring the whole tree is the same as swapping the children of every node. The order you visit nodes in doesn't matter, as long as you visit each one exactly once.

```
 swap at 4:      4            swap at 7:     4           swap at 2:      4
               /   \                       /   \                       /   \
              7     2                     7     2                     7     2
             / \   / \                   / \   / \                   / \   / \
            6   9 1   3                 9   6 1   3                 9   6 3   1
```

Because each swap is independent, pre-order, post-order, BFS and DFS with a stack all give the same answer. That freedom is what makes the iterative version easy: push the root, then repeatedly pop a node, swap its children, and push the children.

## How to recognise this pattern

Clues that point to "visit every node once and do a local change":

- The answer for the whole tree is built from the **same small operation at every node** (swap children, add to a sum, count something).
- Nothing at one node depends on results from another node, so the visiting order is free.
- The input is a tree and the output is the same tree, changed.

Other problems that use it: **Maximum Depth (052)**, **Same Tree (055)**, **Symmetric Tree** (this question's L3), **Flatten Binary Tree to Linked List**, **Populating Next Right Pointers**.

## Approaches

**1. Recursive DFS: O(n) time, O(h) stack.** `h` is the height of the tree.

```
invert(node):
  if node is null: return null
  swap(node.left, node.right)
  invert(node.left); invert(node.right)
  return node
```

**2. Build a new mirrored tree: O(n) time, O(n) extra space.** Correct, but wastes memory if in-place is allowed. Keep it for L3.

**3. Iterative with an explicit stack (or a queue): O(n) time, O(w) or O(h) space.** No call-stack limit. This is the version that passes L2.

```
stack = [root]
while stack not empty:
  node = stack.pop()
  swap(node.left, node.right)
  push the non-null children
```

**How to talk through it:** "Each node just needs its children swapped, and the order doesn't matter. The recursive version is three lines. The catch is that recursion depth is the tree height. A balanced tree with a million nodes is only 20 deep, but a skewed tree can be as deep as it is big, and JavaScript runs out of stack at around ten thousand frames. So I'll use an explicit stack, which lives on the heap and can grow as large as memory allows."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Invert in place | Swap at every node. Any traversal order works. |
| L2 | 100,000-deep trees | Replace the call stack with an array used as a stack. Same O(n) time. |
| L3 | Mirrored copy, symmetric check | Walk two trees side by side with a stack of **pairs**. For the copy, the pair is (original, copy). For symmetry, it's (left side, right side). |

### Why does a stack of pairs solve both L3 parts?

Both L3 functions compare or build two trees in lock-step. In `invertedCopy`, when you're at original node `o` and its copy `c`, the copy's left child is built from `o.right`, and the next pair to process is `(o.right, c.left)`. In `isSymmetric`, a tree is symmetric when its left subtree mirrors its right subtree. Two nodes `a` and `b` mirror each other when their values match, `a.left` mirrors `b.right` (the outer pair), and `a.right` mirrors `b.left` (the inner pair). Pushing those two pairs is the whole algorithm.

### In place or copy?

In-place inversion changes data the caller may still be using. If the tree is shared (a cached DOM tree, or an immutable state object in Redux or React), mutating it causes bugs far away from your code. Ask the interviewer which they want. If they don't care, say you're doing it in place and why.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function invertTree(root: TreeNode | null): TreeNode | null {
  const stack: TreeNode[] = root ? [root] : [];
  while (stack.length > 0) {
    const node = stack.pop()!;
    const tmp = node.left;
    node.left = node.right;
    node.right = tmp;
    if (node.left) stack.push(node.left);
    if (node.right) stack.push(node.right);
  }
  return root;
}

export function isSymmetric(root: TreeNode | null): boolean {
  if (!root) return true;
  const stack: [TreeNode | null, TreeNode | null][] = [[root.left, root.right]];
  while (stack.length > 0) {
    const [a, b] = stack.pop()!;
    if (a === null && b === null) continue;
    if (a === null || b === null || a.val !== b.val) return false;
    stack.push([a.left, b.right], [a.right, b.left]);   // outer pair, inner pair
  }
  return true;
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `invertTree` | O(n) | O(h) for the stack with DFS. It can reach O(n) on some shapes, but never more. |
| `invertedCopy` | O(n) | O(n) for the new tree, plus the stack |
| `isSymmetric` | O(n), and it stops at the first mismatch | O(h) to O(n) for the stack |

## Common mistakes

1. **Swapping in the wrong order:** `node.left = node.right; node.right = node.left;` without a temporary loses the left subtree. Use a temp or destructuring: `[node.left, node.right] = [node.right, node.left]`.
2. **Recursing with the new pointers and the old ones mixed up**, for example `node.left = invert(node.right); node.right = invert(node.left)`. The second line reads the already-overwritten `left`. Save both children first.
3. **Recursion on a skewed tree.** It works on every example in the problem statement and then throws `RangeError: Maximum call stack size exceeded` on a 100,000-node chain.
4. **Returning `undefined` for the empty tree** instead of `null`, or forgetting to return the root at all.
5. **In `isSymmetric`, comparing `a.left` with `b.left`.** That checks that the two halves are equal, not mirrored. The pairs are (outer, outer) and (inner, inner).
6. **Checking symmetry with level-order values only.** `[1, 2, 2, null, 3, null, 3]` has palindromic-looking values on each level once nulls are dropped, but the shape isn't symmetric. Include the gaps, or compare node pairs.
7. **`invertedCopy` that secretly mutates.** Calling `invertTree(cloneOf(root))` is fine; calling `invertTree(root)` and returning it is not.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | The basic swap works at every level. |
| empty and single node | Base cases, and that the same object comes back. |
| in place, and twice restores | Inversion is its own inverse; the root object is reused (no copying). |
| lopsided shapes, duplicates, negatives | Only shape changes; values are never compared. |
| 300 random trees vs a recursive reference | Catches mistakes 1 and 2 on shapes nobody thought to write by hand. |
| 100,000-deep left chain and zigzag | Fails any recursive solution (mistake 3). |
| 262,143-node perfect tree | O(n) time on a wide tree; a perfect tree's levels come out reversed. |
| `invertedCopy` leaves the input alone | Mistake 7, and the copy doesn't share nodes. |
| symmetric examples | Includes the shape trap from mistake 6. |
| tree joined to its own mirror | A random property test: always symmetric, and changing one value breaks it. |
| two mirrored 50,000-deep chains | `isSymmetric` must be iterative too. |

## How to test

```bash
cd practice/dsa
npm test -- 051
npx vitest 051                  # watch mode
npx vitest run 051 -t "L2"      # one level
npm run test:solution -- 051
```

## Follow-up questions to expect

- **"Why does BFS work as well as DFS here?"** Each node's swap is independent of every other node, so any order that visits each node once works. BFS uses memory proportional to the widest level; DFS uses memory proportional to the height. For a bushy tree DFS uses less; for a deep, thin tree BFS uses less.
- **"Can you do it with O(1) extra space?"** Yes, with a Morris-style traversal that temporarily reuses null pointers as threads back to ancestors. It's tricky to combine with swapping, because the swap changes which pointers are threads. In an interview, describe it and say the stack version is what you'd ship.
- **"The tree is too big for memory and stored on disk as rows of (id, left_id, right_id)."** Inverting is then just swapping two columns in every row: `UPDATE nodes SET left_id = right_id, right_id = left_id`. Nothing about the order matters, so it parallelises across rows trivially.
- **"The tree is shared by other threads or code."** Don't mutate it. Return a copy (L3), or use a persistent (immutable) tree where a change creates new nodes along one path and shares the rest.
- **"Mirror an N-ary tree."** Reverse each node's children array instead of swapping two pointers. Same traversal, same complexity.
