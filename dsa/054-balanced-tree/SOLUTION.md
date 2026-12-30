# 054 · Balanced Binary Tree: Solution and analysis

## Why interviewers ask this

- **It tests whether you can avoid repeated work in a tree.** The direct answer ("check the root's subtree heights, then recurse") recomputes heights over and over. The interviewer wants the version where one bottom-up pass computes each height once and carries a failure signal up.
- **It's why self-balancing trees exist.** AVL trees use exactly this rule (heights differ by at most 1). Red-black trees use a looser rule. Java's `TreeMap`, C++'s `std::map` and many database indexes are balanced trees, because an unbalanced BST turns O(log n) lookups into O(n).
- **The L3 follow-up is practical.** "Your BST got skewed because data arrived sorted. Fix it." The answer (in-order to a sorted list, then build from the middle) is the same idea used to bulk-load B-tree indexes.

**At SDE-2 level, they expect you to:** explain why the top-down version is O(n log n) or worse, write the single-pass version, and explain why "balanced" matters for search trees.

## The key idea

Balanced-ness needs the two child heights at every node, and heights are naturally computed bottom-up. So compute heights bottom-up, and check the difference at the same moment:

```
 height(node):
   l = height(left), r = height(right)
   if |l - r| > 1: the whole tree is unbalanced, stop
   return 1 + max(l, r)
```

A common trick in the recursive version is to return `-1` as the height to mean "unbalanced below here", so the failure travels up without a separate flag.

```
          1           heights computed children first:
         / \            4,4 → 1 each;  3 (left) → 2;  3 (right) → 1
        2   2           2 (left) → 3;  2 (right) → 1
       / \              at 1: |3 - 1| = 2 > 1  → false
      3   3
     / \
    4   4
```

## How to recognise this pattern

Clues that point to "bottom-up DFS that returns a value and can fail early":

- A property must hold **at every node**, and checking it needs information from **both subtrees**.
- The brute force calls a helper (height, size, min/max) at each node.
- You can mark failure inside the returned value (`-1`, `null`, or a flag).

Other problems that use it: **Diameter of Binary Tree (053)**, **Validate BST (061)** (returns min and max), **Largest BST Subtree**, **Count Univalue Subtrees**.

## Approaches

**1. Top-down: O(n log n) on balanced trees, O(n²) worst case.**

```
isBalanced(node) = node is null
  or ( |height(node.left) - height(node.right)| <= 1
       and isBalanced(node.left) and isBalanced(node.right) )
```

Each node's height is recomputed once for every ancestor. In practice the root check usually fails fast on a very skewed tree, so the worst case is rare, but it's still wasted work and it recurses.

**2. Bottom-up with a sentinel: O(n) time, O(h) stack.** Each height is computed once.

```
check(node):
  if node is null: return 0
  l = check(node.left);  if l == -1: return -1
  r = check(node.right); if r == -1: return -1
  if |l - r| > 1: return -1
  return 1 + max(l, r)
isBalanced = check(root) != -1
```

**3. Iterative bottom-up: O(n) time, O(n) space.** Produce a children-first order (reversed pre-order) and fill a height map. Return `false` at the first bad node. This is the version that passes L2.

**How to talk through it:** "The definition is recursive, so the first version writes itself, but it calls `height` from every node, which repeats work. Heights are built bottom-up anyway, so I'll compute them once in post-order and check the difference as I go, returning early on the first failure. That's O(n). Because a skewed tree can be very deep, I'll do the post-order with an explicit stack."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Balanced check | Height difference at **every** node, not just the root. |
| L2 | O(n), no recursion | Children-first order from a stack; heights in a `Map`; early return. |
| L3 | Rebuild a skewed BST as a balanced one | In-order traversal gives sorted values; the middle element becomes the root, recursively. |

### Why "middle as root" gives the minimum height

Picking the middle splits the remaining values into two halves whose sizes differ by at most one. Each level halves the problem, so after `ceil(log2(n + 1))` levels everything is placed, which is the fewest levels any binary tree with `n` nodes can have. Recursion is safe in the build step because its depth is only about log2(n), around 17 for 100,000 values. The in-order traversal is done with a stack, because the input can be a 100,000-deep chain.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function isBalanced(root: TreeNode | null): boolean {
  const order: TreeNode[] = [];
  const stack: TreeNode[] = root ? [root] : [];
  while (stack.length > 0) {
    const node = stack.pop()!;
    order.push(node);
    if (node.left) stack.push(node.left);
    if (node.right) stack.push(node.right);
  }
  const height = new Map<TreeNode, number>();
  for (let i = order.length - 1; i >= 0; i--) {     // children before parents
    const node = order[i]!;
    const l = node.left ? height.get(node.left)! : 0;
    const r = node.right ? height.get(node.right)! : 0;
    if (Math.abs(l - r) > 1) return false;
    height.set(node, 1 + Math.max(l, r));
  }
  return true;
}

// balanceBST: iterative in-order into `sorted`, then
const build = (lo: number, hi: number): TreeNode | null => {
  if (lo > hi) return null;
  const mid = (lo + hi) >>> 1;
  return new TreeNode(sorted[mid]!, build(lo, mid - 1), build(mid + 1, hi));
};
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `isBalanced` (bottom-up) | O(n), often less because of the early exit | O(n) iterative (O(h) recursive) |
| `isBalanced` (top-down) | O(n log n) balanced, O(n²) worst case | O(h) |
| `balanceBST` | O(n) | O(n) for the sorted values and the new tree |

## Common mistakes

1. **Checking only the root.** Two long chains hanging off the root give equal heights at the root and a badly unbalanced tree below it.
2. **Confusing "balanced" with "complete" or "perfect".** `[3, 9, 20, null, null, 15, 7]` is balanced but not complete.
3. **Recomputing heights at every node** (the top-down approach) and calling it O(n).
4. **Not stopping early.** Once a subtree fails, keep returning the failure; don't carry on computing.
5. **Recursion on a 100,000-deep chain**, which overflows the stack before it can return `false`.
6. **In L3, inserting the sorted values one by one into a new BST.** That rebuilds the same chain. Build from the middle out.
7. **In L3, an off-by-one in the middle index** (`(lo + hi) / 2` without flooring in JavaScript gives a fraction).

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | The definition, both answers. |
| empty and single node | Base cases. |
| two chains under the root | Mistake 1: the root looks fine, its children don't. |
| difference 1 allowed, 2 not | The boundary of the rule. |
| 400 random trees vs the top-down reference | Mix of random shapes and random AVL-shaped trees with possible damage, so both answers appear. |
| 100,000-node chains | No recursion (mistake 5). |
| perfect tree of 262,143 nodes | O(n) on the largest balanced input. |
| Fibonacci tree of height 22 | The sparsest possible balanced tree: every node has the maximum allowed difference of 1. |
| two extra nodes deep in a perfect tree | The failure is near the bottom, so the code must check every node. |
| L3 small skewed BST, empty, single | Basic rebalancing. |
| L3 200 random BSTs | Same values, sorted in-order, balanced, and exactly the minimum height. |
| L3 100,000-node chain | Iterative in-order, linear time, height 17. |

## How to test

```bash
cd practice/dsa
npm test -- 054
npx vitest 054                  # watch mode
npx vitest run 054 -t "L2"      # one level
npm run test:solution -- 054
```

## Follow-up questions to expect

- **"How do AVL trees stay balanced after inserts?"** Each node stores its height. After an insert, walk back up to the root updating heights. At the first node where the difference becomes 2, do one or two **rotations** (local pointer swaps) to fix it. Each insert is O(log n).
- **"Why do red-black trees use a looser rule?"** They guarantee the longest path is at most twice the shortest, rather than a height difference of 1. That allows a few more levels, but needs fewer rotations on insert and delete, which is why Java's `TreeMap` and the C++ standard library use them. AVL trees are a bit faster to search; red-black trees are a bit faster to update.
- **"Your data arrives sorted, so your BST becomes a chain. What do you do in production?"** Use a self-balancing tree (or a B-tree in a database), or rebalance periodically as in L3. Scapegoat trees rebuild a subtree, L3-style, only when it gets too unbalanced.
- **"Is a balanced tree always a valid BST?"** No. Balance is about shape only; BST is about value order. They're independent checks.
- **"Can you check balance in O(1) extra space?"** With a Morris-style traversal you can visit nodes without a stack, but you still need each child's height when you process the parent, which needs storage. In practice, store the height on the nodes themselves (like an AVL tree) if you need this check often.
