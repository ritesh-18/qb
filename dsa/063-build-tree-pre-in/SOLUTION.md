# 063 · Construct Binary Tree from Preorder and Inorder Traversal: Solution and analysis

## Why interviewers ask this

- **It tests whether you understand what traversals mean**, not just how to print them. You must explain why preorder tells you the root and inorder tells you what is left and right of it.
- **It's a clean divide-and-conquer problem** with an easy-to-miss performance trap: `indexOf` inside the recursion makes it O(n²), and slicing arrays doubles the memory traffic. Interviewers watch whether you add a hash map and pass indices instead of copies.
- **It's related to real work.** Rebuilding a structure from a serialised form is what compilers do with syntax trees, what browsers do when parsing HTML into the DOM, and what question 065 (serialise a tree) is about. It also leads into the discussion "why does preorder alone not identify a tree, but preorder with null markers does?".

**At SDE-2 level, they expect you to:** explain the idea with a drawing, write the recursive version with a value-to-index map in about 15 minutes, state O(n) time, and know why duplicates break the problem. The iterative version is a strong bonus.

## The key idea

- The **first** value in preorder is the root.
- Find that root in inorder. Everything to its **left** in inorder is the left subtree; everything to its **right** is the right subtree. That gives the left subtree's size.
- In preorder, the root is followed by the whole left subtree, then the whole right subtree. Recurse on both parts.

```
preorder: [3 | 9 | 20 15 7]        inorder: [9 | 3 | 15 20 7]
           ^   ^     ^                       ^   ^     ^
         root left  right                  left root  right
                                    left size = 1
```

A hash map from value to inorder index makes "find the root in inorder" O(1).

### The iterative version (used for L2)

Read preorder from left to right. Keep a stack: the path of nodes that are still waiting for their right child. Keep a pointer into inorder.

- If the stack top is **not** the next inorder value, the stack top still has unfinished left work, so the new value is its **left** child.
- If it **is**, the stack top's left side is done. Pop nodes while they match inorder (each match means "this node and its left subtree are finished"). The new value is the **right** child of the last node popped.

```
pre = [3, 9, 20, 15, 7], in = [9, 3, 15, 20, 7]

3: root                         stack [3]
9: top 3 ≠ in[0]=9 → 3.left=9    stack [3, 9]
20: top 9 = in[0] → pop 9; top 3 = in[1] → pop 3; 3.right=20     stack [20]
15: top 20 ≠ in[2]=15 → 20.left=15                               stack [20, 15]
7: pop 15 (= in[2]), pop 20 (= in[3]) → 20.right=7               stack [7]
```

Each node is pushed once and popped once, so it is O(n), with no recursion.

## How to recognise this pattern

- "Given two traversals, reconstruct" → find the root in one, split with the other.
- Any recursion where you **search** a range at each level → precompute a hash map of positions.
- Any recursion that **slices** arrays → pass `(start, end)` indices instead.
- Related problems: **Construct from Postorder and Inorder** (L3), **Construct BST from Preorder** (no inorder needed: the BST ordering tells you the split; see 065 L3), **Convert Sorted Array to BST**, **Serialize and Deserialize Binary Tree** (065).

## Approaches

**1. Brute force: `indexOf` and `slice`.** Find the root with `inorder.indexOf(rootVal)`, slice both arrays, recurse. Each level does O(n) work; for a skewed tree there are n levels, so O(n²) time and O(n²) memory from copies.

```ts
const i = inorder.indexOf(preorder[0]);
root.left = build(preorder.slice(1, i + 1), inorder.slice(0, i));
root.right = build(preorder.slice(i + 1), inorder.slice(i + 1));
```

**2. Better: hash map and indices.** Build `pos: Map<value, inorderIndex>` once. Recurse with `(inStart, inEnd)` and a shared preorder pointer that moves forward one step per node. O(n) time and space, O(h) recursion depth.

```ts
let p = 0;
const build = (lo, hi) => {
  if (lo > hi) return null;
  const root = new TreeNode(preorder[p++]);
  const mid = pos.get(root.val)!;
  root.left = build(lo, mid - 1);
  root.right = build(mid + 1, hi);
  return root;
};
```

**3. Optimal for deep trees: the stack algorithm.** O(n) time, O(h) explicit stack, no hash map, no recursion. That is the reference solution.

**How to talk through it:** draw a small tree and its two traversals, point at the root, and show the split. Write approach 2 directly, mentioning that `indexOf` and `slice` would make it O(n²). If they ask about deep trees or memory, describe approach 3.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Build from preorder and inorder | Root from preorder, split by inorder. Reject length mismatches with `RangeError`. |
| L2 | O(n), 100k-deep trees | Iterative stack algorithm: each node pushed and popped once, no recursion. |
| L3 | Postorder and inorder | Mirror image: postorder read backwards is root, right, left. Run the same algorithm from the end and swap left with right. |

### Why does the mirror trick work for L3?

Reversing postorder gives `node, right, left`, which is preorder of the mirrored tree. Reversing inorder gives `right, node, left`, which is inorder of the mirrored tree. So the L2 algorithm run on the reversed arrays, attaching to `right` where it used to attach to `left`, builds the original tree.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function buildTree(preorder: readonly number[], inorder: readonly number[]): TreeNode | null {
  checkLengths(preorder, inorder);
  if (preorder.length === 0) return null;
  const root = new TreeNode(preorder[0]!);
  const stack: TreeNode[] = [root];
  let inIdx = 0;
  for (let i = 1; i < preorder.length; i++) {
    const child = new TreeNode(preorder[i]!);
    let parent = stack[stack.length - 1]!;
    if (parent.val !== inorder[inIdx]) {
      parent.left = child;                       // parent still has a left side to fill
    } else {
      while (stack.length > 0 && stack[stack.length - 1]!.val === inorder[inIdx]) {
        parent = stack.pop()!;                   // this node's left side is finished
        inIdx++;
      }
      parent.right = child;
    }
    stack.push(child);
  }
  return root;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `buildTree` (stack) | O(n) | O(h) stack, plus the O(n) output tree |
| `buildTree` (recursive with map) | O(n) | O(n) map, O(h) call stack |
| `buildTreeFromPostIn` | O(n) | O(h) |

## Common mistakes

1. **`indexOf` in every call.** O(n²) on a chain. Use a map or the stack algorithm.
2. **Slicing arrays.** Each slice copies; on a chain that is O(n²) memory traffic. Pass indices.
3. **Wrong split sizes.** The left subtree in preorder is `preorder[1 .. leftSize]`, where `leftSize = mid - inStart`, not `mid`. Using `mid` directly only works for the top call.
4. **Building the right subtree before the left with a shared preorder pointer.** The pointer must follow preorder order: root, then left, then right. (For L3 with postorder read backwards, it's right before left.)
5. **Assuming the problem works with duplicates.** With `[1, 1]` the tree could be a left or a right child; the answer isn't unique. Say so if asked.
6. **Recursing on a 100,000-deep tree.** It overflows the call stack.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| empty and single node | Base cases. |
| standard example | The core behaviour, compared through `toArray`. |
| left-only and right-only trees | Shapes where wrong split sizes (mistake 3) show up. |
| RangeError on length mismatch | Input validation, checked by class. |
| 200 random trees | Rebuilt exactly from the traversals produced by the test's own traversal code. |
| random 200,000-node tree under 1.5 s | O(n) time. |
| 100,000-deep left chain, right chain and zigzag | No recursion; also checks that the stack algorithm handles every mix of left and right. |
| L3 example, random trees, deep zigzag | The mirror algorithm. |
| L3 agrees with L1 | Both functions build the same tree from different inputs. |

## How to test

```bash
cd practice/dsa
npm test -- 063
npx vitest 063                  # watch mode
npx vitest run 063 -t "L2"      # one level
npm run test:solution -- 063
```

## Follow-up questions to expect

- **"Can you build it from preorder and postorder?"** Not uniquely in general: if a node has one child, you can't tell whether it's left or right. It is unique for **full** binary trees (every node has 0 or 2 children). The algorithm: the value after the root in preorder is the left child's root; find it in postorder to get the left subtree's size.
- **"What if values repeat?"** Then the answer may not be unique, and the map no longer works. You would need node identities (for example unique IDs) in the traversals.
- **"Why not just serialise with null markers?"** If you control the format, preorder with null markers alone is enough to rebuild the tree (065). Two traversals are what you get when you don't control the format, for example in exam questions or when reconstructing from logs.
- **"Validate the input: what if the traversals don't match any tree?"** Check that both arrays contain the same set of values, and during the build check that every popped value matches inorder in order and that the stack is empty at the end with `inIdx === n`. If not, throw.
- **"How much memory does it use for a million nodes?"** The output tree dominates. The recursive version adds a map of n entries; the stack version adds only O(h). In JavaScript each `TreeNode` object costs several dozen bytes, so a million nodes is tens of megabytes.
