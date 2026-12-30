# 055 · Same Tree: Solution and analysis

## Why interviewers ask this

- **It's a building block.** Comparing two structures node by node is the inner loop of Subtree of Another Tree (056), of symmetric-tree checks (051) and of deep-equality functions like Node's `assert.deepStrictEqual` or Lodash's `isEqual`.
- **It tests base cases.** The whole difficulty is the four null combinations (both null, one null, neither). Candidates who write `if (!p || !q) return false` before checking "both null" fail the simplest test.
- **The follow-up tests reasoning.** Flip equivalence looks like it needs trying both pairings at every node (exponential). The insight is that unique values tell you which pairing to use.
- **It's real.** React's reconciler compares an old and a new element tree to decide what to re-render. Git and Merkle trees compare directory trees, using hashes to skip identical subtrees.

**At SDE-2 level, they expect you to:** write L1 bug-free in a few minutes, do it iteratively when asked, and reason clearly about the complexity of the flip version.

## The key idea

Walk both trees **at the same time**, one pair of nodes at a time:

```
 pair (a, b):
   both null          → fine, nothing more to check here
   exactly one null   → shapes differ → false
   values differ      → false
   otherwise          → check pairs (a.left, b.left) and (a.right, b.right)
```

Use a stack of **pairs** to avoid recursion. For flip equivalence, the only change is which pairs you push: straight `(left, left), (right, right)` or crossed `(left, right), (right, left)`.

## How to recognise this pattern

Clues that point to "traverse two trees in lock-step":

- The question compares two trees (equal, mirror, equivalent, merge, overlay).
- The answer at a pair of nodes depends on the answers at pairs of their children.
- A recursive function would take two node arguments.

Other problems that use it: **Symmetric Tree (051 L3)**, **Subtree of Another Tree (056)**, **Merge Two Binary Trees**, **Leaf-Similar Trees**, **Flip Equivalent Binary Trees** (this L3).

## Approaches

**1. Recursive: O(n) time, O(h) stack.**

```
same(a, b):
  if a is null or b is null: return a == b      // true only if both are null
  return a.val == b.val and same(a.left, b.left) and same(a.right, b.right)
```

**2. Serialise both and compare strings: O(n) time, O(n) space.** Works only if the serialisation includes null markers, and it does all the work even when the roots differ. Mention it, don't use it.

**3. Iterative with a stack of pairs: O(n) time, O(h) to O(n) space.** Stops at the first difference. This is what passes L2.

**How to talk through it:** "I'll walk both trees together. At each pair, if both are null that branch matches; if only one is null, or the values differ, they're not the same; otherwise I check both child pairs. To handle very deep trees I'll keep the pairs on an explicit stack instead of recursing."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Same tree | Four null cases handled in the right order. |
| L2 | 100,000-deep trees, early exit | Stack of pairs. Return `false` the moment a pair differs. |
| L3 | Flip equivalence | Unique values decide the pairing, so each pair produces only one set of child pairs. |

### Why flip equivalence isn't exponential

The obvious recursion tries both options at every node:

```
flip(a, b) = a.val == b.val and (
  (flip(a.left, b.left) and flip(a.right, b.right)) or
  (flip(a.left, b.right) and flip(a.right, b.left)) )
```

That looks like it branches four ways per level. But with unique values, at most one option can work: `a.left` must pair with the child of `b` that has the same value (or with null, if `a.left` is null). So compare `a.left.val` with `b.left.val`. If they match, go straight; otherwise go crossed. If the crossed pairing is also wrong, the next pair check catches it. Each node is visited once, so it's O(n).

Without unique values this shortcut fails, and you'd use **canonical forms**: at every node put the child with the "smaller" serialisation on the left, then compare the canonical trees. That's O(n log n) or better with hashing.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function isSameTree(p: TreeNode | null, q: TreeNode | null): boolean {
  const stack: [TreeNode | null, TreeNode | null][] = [[p, q]];
  while (stack.length > 0) {
    const [a, b] = stack.pop()!;
    if (a === null && b === null) continue;
    if (a === null || b === null || a.val !== b.val) return false;
    stack.push([a.left, b.left], [a.right, b.right]);
  }
  return true;
}

// flipEquiv: same loop, but choose the pairing using the unique child values
if (valOf(a.left) === valOf(b.left)) stack.push([a.left, b.left], [a.right, b.right]);
else stack.push([a.left, b.right], [a.right, b.left]);
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `isSameTree` | O(min(n, m)): stops at the first difference | O(h) to O(n) for the stack |
| `flipEquiv` (unique values) | O(min(n, m)) | O(h) to O(n) |
| Naive flip recursion | Worst case much worse than linear without the unique-value shortcut | O(h) |

## Common mistakes

1. **Checking "one is null" before "both are null"**, so `isSameTree(null, null)` returns `false`.
2. **Comparing only values in a traversal order**, for example in-order lists. `[1, 2]` and `[1, null, 2]` have different shapes but can produce the same value list in some orders. Include nulls or compare pairs.
3. **Serialising without separators.** `[1, 23]` and `[12, 3]` both become `"123"`. Use a delimiter and null markers.
4. **Using `a.val == b.val` with mixed types** in loosely typed code. In TypeScript use `===`.
5. **Recursion on a 100,000-deep tree.**
6. **In L3, trying both pairings at every node** without the unique-value shortcut. It's correct, but much slower on large trees and hard to analyse.
7. **In L3, reading `a.left.val` when `a.left` is null.** Compare values through a helper that returns `null` for a missing child.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| equal trees | The basic case. |
| same values, different positions | Mistake 2: shape matters. |
| empty-tree combinations | Mistake 1. |
| negatives and zero | Exact value comparison. |
| 400 random pairs vs a recursive reference | Clones (true), clones with one changed value, and unrelated trees with tiny value ranges. |
| identical 100,000-node chains | No recursion (mistake 5). |
| difference only at the bottom of a chain | The code must keep going until the very end. |
| difference only in which side the last node hangs | Shape at the deepest level. |
| two 262,143-node perfect trees | Linear time; then one leaf changed. |
| L3 classic example | Flips at several levels. |
| L3 different values or shapes | Including a case where a node moves to a different parent. |
| L3 empty and single node | Base cases. |
| L3 random flipped copies | Always equivalent; then one value changed, checked against the brute force. |
| L3 unrelated pairs with the same value set | Tricky false cases where values match but structure doesn't. |

## How to test

```bash
cd practice/dsa
npm test -- 055
npx vitest 055                  # watch mode
npx vitest run 055 -t "L2"      # one level
npm run test:solution -- 055
```

## Follow-up questions to expect

- **"You need to compare the same huge trees many times."** Store a hash at every node computed from its value and its children's hashes (a **Merkle tree**). Two subtrees with different hashes are definitely different; equal hashes are equal with very high probability. Git, IPFS and Cassandra's anti-entropy repair use this to find what changed without comparing everything.
- **"How would React decide what changed between two UI trees?"** Comparing arbitrary trees optimally is expensive, so React compares level by level: if a node's type changed, it replaces the whole subtree; otherwise it reuses the node and compares children, using `key` props to match children that moved. That's the "same tree" walk with practical shortcuts.
- **"What if values aren't unique in L3?"** Convert each tree to a canonical form (sort the two children at every node by a canonical serialisation or hash) and compare those. Or memoise the four-way recursion on pairs of nodes.
- **"Compare two trees stored on different machines."** Send hashes, not trees. Compare root hashes; if they differ, request the child hashes and recurse only into differing branches. This is how rsync-like and Merkle-based sync protocols save bandwidth.
- **"Is this the same as checking deep equality of two JSON objects?"** Very close. JSON objects are N-ary trees with named children, so you compare key sets at each node instead of left and right. The same null and type edge cases apply, plus cycles if the objects can reference themselves.
