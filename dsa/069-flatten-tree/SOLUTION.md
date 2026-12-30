# 069 · Flatten Binary Tree to Linked List: Solution and analysis

## Why interviewers ask this

- **It's about rewiring pointers safely.** You must change `left` and `right` while still being able to reach every node. One wrong assignment order loses a whole subtree. Interviewers watch whether you save the pointer you're about to overwrite.
- **It has a nice space progression.** The obvious answer uses O(n) memory (collect nodes, then link them). The recursive answer uses O(h). The Morris-style answer uses O(1). Being able to walk through all three shows depth.
- **It relates to real systems.** Converting a tree into a linear sequence in place is what you do when you serialise an index, turn a parse tree into a list of instructions, or reuse nodes to avoid allocation in memory-sensitive code (games, embedded systems).

**At SDE-2 level, they expect you to:** write a correct in-place solution quickly, explain the O(1) space version and why it is O(n) time, and handle the doubly linked list follow-up.

## The key idea

In preorder, the node that comes right before `cur.right` is the **rightmost node of `cur.left`** (the last node of the left subtree's preorder). So:

1. If `cur` has a left subtree, find its rightmost node `pre`.
2. Hang `cur.right` onto `pre.right`.
3. Move the left subtree to the right: `cur.right = cur.left; cur.left = null`.
4. Move to `cur.right` and repeat.

```
    1                1                    1
   / \                \                    \
  2   5      →         2         →  ...     2 → 3 → 4 → 5 → 6
 / \   \              / \
3   4   6            3   4
                          \
                           5
                            \
                             6
(step at 1: rightmost of left subtree is 4; 4.right = 5; move 2 to the right)
```

No stack, no recursion: O(1) extra space. Each node is found as "rightmost of a left subtree" only by walking down right edges that are later skipped over, so the total work is O(n).

## How to recognise this pattern

- "In place", "O(1) extra space" and "tree traversal" in the same sentence → **Morris traversal** ideas: use the tree's own null pointers to remember where to go next.
- "Convert a tree into a list" → decide the order (preorder, in-order), then link each node to the previous one you visited.
- Related problems: **Morris in-order traversal**, **Recover Binary Search Tree** in O(1) space, **Convert BST to Sorted Doubly Linked List** (L3), **Increasing Order Search Tree**, **Populating Next Right Pointers** (O(1) space using already-built links).

## Approaches

**1. Brute force: collect, then link.** Walk preorder into an array of nodes, then set `nodes[i].left = null; nodes[i].right = nodes[i + 1]`. O(n) time, O(n) space. Easy to get right; say it first.

**2. Better: reverse-preorder recursion.** Visit right, then left, then the node, and keep a `prev` pointer:

```ts
let prev = null;
const go = (n) => { if (!n) return; go(n.right); go(n.left); n.right = prev; n.left = null; prev = n; };
```

The list is built from the end backwards. O(n) time, O(h) stack. Elegant, but overflows on a 100,000-deep tree.

**3. Optimal: the rightmost-of-left trick (the reference).** O(n) time, O(1) space, no recursion.

**How to talk through it:** "Simplest is collect the preorder and relink: O(n) space. Recursion in reverse preorder gets it to O(h). For O(1), notice that the node before `cur.right` in preorder is the rightmost node of `cur.left`, so I can splice the right subtree there and move the left subtree over." Draw one step.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Flatten in preorder, in place | Any correct approach; keep node identity, `left = null`. |
| L2 | O(1) extra space, deep trees | Splice `cur.right` after the rightmost node of `cur.left`, then shift the left subtree right. |
| L3 | BST → sorted circular doubly linked list | Iterative in-order walk with a `prev` pointer; link `prev.right = cur`, `cur.left = prev`; close the circle at the end. |

### Why is the L2 loop O(n) when it has an inner loop?

The inner loop walks right edges of the left subtree. After the splice, those nodes are part of the main chain, and the outer loop passes over them one by one, but no later inner loop walks the same right edges again from a higher node, because the left subtree has been moved. Each edge is walked by an inner loop at most once, so the total is O(n).

### L3: why is it safe to rewrite pointers during the walk?

When we visit `cur`, we set `prev.right = cur` and `cur.left = prev`. Both writes are to pointers the walk no longer needs: `prev.right` was already read when `prev` was visited (that's how the walk got into `prev`'s right subtree), and `cur.left` points into the left subtree, which in-order has fully finished before visiting `cur`. `cur.right` is still untouched, and the reference reads it (`node = cur.right`) before doing anything else, so the order of the lines doesn't matter. Being able to explain this argument is worth more than the code.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function flatten(root: TreeNode | null): void {
  let cur = root;
  while (cur !== null) {
    if (cur.left !== null) {
      let pre = cur.left;
      while (pre.right !== null) pre = pre.right;   // last node of the left subtree in preorder
      pre.right = cur.right;
      cur.right = cur.left;
      cur.left = null;
    }
    cur = cur.right;
  }
}

export function treeToDoublyList(root: TreeNode | null): TreeNode | null {
  if (root === null) return null;
  const stack: TreeNode[] = [];
  let node: TreeNode | null = root;
  let first: TreeNode | null = null;
  let prev: TreeNode | null = null;
  while (node !== null || stack.length > 0) {
    while (node !== null) { stack.push(node); node = node.left; }
    const cur = stack.pop()!;
    node = cur.right;                         // read before cur.right gets overwritten
    if (prev === null) first = cur;
    else { prev.right = cur; cur.left = prev; }
    prev = cur;
  }
  first!.left = prev;
  prev!.right = first;
  return first;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `flatten` | O(n) | O(1) |
| `treeToDoublyList` | O(n) | O(h) for the explicit stack (O(1) is possible with Morris in-order) |

## Common mistakes

1. **Overwriting `cur.right` before saving it.** The original right subtree is lost.
2. **Forgetting `cur.left = null`.** The result looks right if you only follow `right`, but it's still a tree, and a later traversal visits nodes twice.
3. **Creating new nodes** instead of reusing the originals. Callers that hold references to nodes see stale objects.
4. **Going to `cur.left` next instead of `cur.right`** after the splice; the left pointer is already null.
5. **Recursing on a 100,000-deep tree.** Stack overflow.
6. **L3: forgetting to close the circle**, or closing it wrongly for a single node (it must point to itself both ways).
7. **L3: returning the root instead of the smallest node.** The list must start at the minimum, which is the leftmost node, not the root.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| standard example | Core behaviour; the checker compares node objects, not values. |
| empty tree and single node | Edge cases. |
| reuses the original nodes | Mistake 3. |
| left-only and right-only trees | Both ends of the shape range. |
| 300 random trees | Against an iterative preorder reference, with repeated values. |
| 100,000-deep left chain and zigzag | No recursion (mistake 5); the zigzag stresses the splice logic. |
| random 300,000 nodes under 1.5 s | O(n) despite the inner loop. |
| idempotent | Flattening a flat list is a no-op. |
| L3 empty, single node, example | Edge cases and mistake 6. |
| L3 300 random BSTs | Both directions of every link checked, plus the wrap-around. |
| L3 100,000-deep BST | Iterative in-order; the head is the leftmost node, far from the root (mistake 7). |

## How to test

```bash
cd practice/dsa
npm test -- 069
npx vitest 069                  # watch mode
npx vitest run 069 -t "L2"      # one level
npm run test:solution -- 069
```

## Follow-up questions to expect

- **"Flatten in in-order instead."** Walk in-order (with a stack, or with Morris traversal for O(1) space), keep a `prev` pointer, and set `prev.right = cur; cur.left = null` at each visit. The head is the leftmost node, so return it, since the root is no longer first.
- **"Undo it: turn the list back into a balanced BST."** If the list is sorted (L3 style), count the nodes, then build recursively by size: build the left half from the list, take the next node as the root, build the right half. O(n) time, O(log n) stack, no new nodes.
- **"Is the O(1) solution safe if other threads read the tree?"** No. In the middle of the loop the structure is neither the old tree nor the final list. Readers would need a lock, or you'd build a new structure and swap a pointer once it's ready.
- **"Why would anyone avoid an O(n) array here?"** Memory: on a device with tight limits, or for a tree with hundreds of millions of nodes, an extra array of pointers can be the difference between fitting and not. Avoiding allocation also reduces garbage-collection pauses.
- **"Generalise L3 to a non-circular list, or to a singly linked list."** Skip the final two lines for non-circular; for singly linked, only set `right` and clear `left`. Same in-order walk.
