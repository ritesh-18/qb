# 061 · Validate Binary Search Tree: Solution and analysis

## Why interviewers ask this

- **It has a famous trap.** Most people first check `left.val < node.val < right.val` at each node. That passes simple examples and is wrong: a value deep in the right subtree can be smaller than an ancestor. The interviewer watches whether you spot this yourself, ideally by drawing a counter-example before coding.
- **It checks you know what a BST really promises.** The useful fact is "an in-order walk of a BST gives sorted values". Every BST question (kth smallest, range sum, iterator, recover a broken BST) builds on it.
- **It's a real check.** Databases, in-memory indexes and sorted maps (for example the red-black trees behind Java's `TreeMap`) rely on this ordering. A bug that breaks it makes lookups silently miss data. Tests for such libraries often include exactly this validator.

**At SDE-2 level, they expect you to:** explain why the parent-child check is wrong, write an O(n) solution in about 10 minutes, handle duplicates and extreme values correctly, and talk about recursion depth when asked "what if the tree is very deep?".

## The key idea

Every node lives inside an **allowed range** set by its ancestors. Going left lowers the upper bound; going right raises the lower bound.

```
            5            range (-∞, +∞)
          /   \
         4     6         4: (-∞, 5)     6: (5, +∞)
              / \
             3   7       3: (5, 6)  ✗  3 is not > 5
```

An equivalent and often simpler view: **the in-order sequence must be strictly increasing**. For the tree above the in-order walk gives `4, 5, 3, 6, 7`, and `3` after `5` breaks it. So you only need to remember the previous value you visited.

## How to recognise this pattern

- The problem mentions a **BST** and asks about order, ranks or validity: think "in-order is sorted".
- A property must hold **between a node and all its ancestors**, not just its parent: pass a range (or some state) down the recursion.
- Other problems that use the same idea: **Kth Smallest in a BST** (062), **Recover a BST where two nodes were swapped** (find the two dips in the in-order sequence), **BST Iterator** (an in-order walk with an explicit stack), **Convert Sorted Array to BST**.

## Approaches

**1. Brute force: compare each node with its whole subtrees.** For every node, collect the max of the left subtree and the min of the right subtree, and compare. O(n²) on a chain, O(n log n) on a balanced tree.

```
valid(node) = max(left subtree) < node.val < min(right subtree) and valid(left) and valid(right)
```

**2. Better: pass a range down.** `check(node, low, high)`: the node's value must be in `(low, high)`; recurse left with `(low, node.val)` and right with `(node.val, high)`. O(n) time, O(h) stack, where h is the height.

```ts
const check = (n, lo, hi) => n === null || (lo < n.val && n.val < hi && check(n.left, lo, n.val) && check(n.right, n.val, hi));
check(root, -Infinity, Infinity);
```

**3. Optimal for deep trees: iterative in-order.** Walk in-order with an explicit stack and compare each value with the previous one. Same O(n) time, but the stack is a normal array on the heap, so a 100,000-deep chain is fine.

**How to talk through it:** start by saying the parent-child check and drawing why it fails. Say "so the constraint comes from all ancestors", then give the range version. When the interviewer asks about deep trees, convert it to the iterative in-order version. If you start with in-order, mention the range version as an alternative; some interviewers want to see both.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Validate a BST | Range check or in-order "strictly increasing". Use `-Infinity`/`Infinity` or a "no previous value yet" flag, never a magic number. |
| L2 | 100k-deep trees, O(n) | Iterative in-order with an explicit stack. Recursion in V8 typically overflows at around 10,000 frames. |
| L3 | Largest BST subtree | Post-order: each subtree reports `(isBST, size, min, max)`, so the parent decides in O(1). |

### Why not `Number.MIN_SAFE_INTEGER` as the starting bound?

Because a node can have that exact value, and then `node.val > low` is false and a valid tree is rejected. This is the classic LeetCode bug where people used `Integer.MIN_VALUE` and failed on a tree containing it. `-Infinity`, `null` or a `hasPrev` flag avoids it.

### Why does L3 need post-order?

Whether a subtree is a BST depends on its children's results (are they BSTs, what are their min and max). So you must finish the children before the parent: that is post-order. Doing it top-down means re-checking each subtree from scratch, which is O(n²).

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function isValidBST(root: TreeNode | null): boolean {
  const stack: TreeNode[] = [];
  let node = root;
  let hasPrev = false;
  let prev = 0;
  while (node !== null || stack.length > 0) {
    while (node !== null) { stack.push(node); node = node.left; }   // go as far left as possible
    const top = stack.pop()!;
    if (hasPrev && top.val <= prev) return false;                   // <= rejects duplicates
    hasPrev = true;
    prev = top.val;
    node = top.right;
  }
  return true;
}

export function largestBSTSubtree(root: TreeNode | null): number {
  let best = 0;
  const visit = (node: TreeNode | null): Info => {
    if (node === null) return { isBST: true, size: 0, min: Infinity, max: -Infinity };
    const l = visit(node.left);
    const r = visit(node.right);
    if (l.isBST && r.isBST && l.max < node.val && node.val < r.min) {
      const size = l.size + r.size + 1;
      best = Math.max(best, size);
      return { isBST: true, size, min: Math.min(l.min, node.val), max: Math.max(r.max, node.val) };
    }
    return { isBST: false, size: 0, min: 0, max: 0 };
  };
  visit(root);
  return best;
}
```

The empty subtree returns `min: Infinity, max: -Infinity`. That makes `l.max < node.val` and `node.val < r.min` true automatically for a missing child, so no special cases are needed.

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `isValidBST` | O(n) | O(h) for the explicit stack (h = height, up to n for a chain) |
| `largestBSTSubtree` | O(n) | O(h) call stack |

## Common mistakes

1. **Checking only parent and children.** `[5, 4, 6, null, null, 3, 7]` passes that check and is invalid.
2. **Using a magic number for "no bound".** `Number.MIN_SAFE_INTEGER` or `-2147483648` as the starting bound rejects trees that contain that value.
3. **Using `<` where you need `<=`.** Duplicates must make the tree invalid, so the in-order check is `top.val <= prev → false`.
4. **Collecting the whole in-order list, then checking it.** It works and is O(n), but uses O(n) extra memory. Comparing with the previous value is enough. Mention it as a first step if you like.
5. **Recursing on a deep tree.** Fine in an interview on a whiteboard, but it crashes on a 100k chain. Know the iterative version.
6. **L3: checking each subtree from scratch.** Calling `isValidBST` on every node is O(n²). Return the range from the children instead.
7. **L3: confusing "subtree" with "any connected piece".** The largest BST subtree must include all descendants of its root.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| empty tree and single node | Base cases return `true`. |
| simple valid and invalid trees | The core behaviour. |
| checks the whole subtree | Catches mistake 1 (`3` deep in the right subtree, `11` deep in the left). |
| rejects duplicates | Catches mistake 3, on both the left and the right side. |
| extreme values | Catches mistake 2 with `MIN_SAFE_INTEGER` and the 32-bit limits. |
| 300 random trees vs brute force | Half are valid BSTs, half have one value broken. Compared with an O(n²) reference written in the test file. |
| 100k-deep left and right chains | Recursive solutions overflow the stack here (mistake 5). |
| violation at the bottom of a deep chain | The walk really reaches the end and doesn't stop early with `true`. |
| balanced 300k nodes under 1.5 s | O(n) time. |
| L3 examples and random trees vs brute force | Post-order logic, including the all-equal tree `[1, 1, 1]` where the answer is 1. |

## How to test

```bash
cd practice/dsa
npm test -- 061
npx vitest 061                  # watch mode
npx vitest run 061 -t "L2"      # one level
npm run test:solution -- 061
```

## Follow-up questions to expect

- **"Allow duplicates on the left (`left <= node < right`)."** Change the comparisons to match the rule. With in-order alone you can't tell which side a duplicate is on, so switch to the range method: left child range `(low, node.val]`, right child range `(node.val, high)`.
- **"Two nodes of a BST were swapped by mistake. Fix it without changing the structure."** Walk in-order and find the places where the sequence goes down. One dip means the two nodes are adjacent; two dips mean the first node of the first dip and the second node of the second dip. Swap their values. Morris traversal makes it O(1) extra space.
- **"Can you do it in O(1) extra space?"** Yes, with **Morris traversal**: temporarily point each in-order predecessor's right pointer back to the current node, so you can return without a stack, and undo the link on the way back. O(n) time. Mention that it mutates the tree temporarily, which is unsafe if other threads are reading it.
- **"The tree is too big for memory and stored on disk."** A B-tree index on disk is validated page by page: check that each page's keys are sorted and lie within the bounds given by the parent page's separator keys. It is the same range idea applied to pages instead of nodes.
- **"How would you validate it in parallel?"** Split at the root: validate the left subtree with range `(low, root.val)` and the right with `(root.val, high)` on different workers. The range version parallelises naturally; the in-order version doesn't, because it depends on the previous value.
