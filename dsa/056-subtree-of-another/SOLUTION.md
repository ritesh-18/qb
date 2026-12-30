# 056 · Subtree of Another Tree: Solution and analysis

## Why interviewers ask this

- **It combines two skills.** You need Same Tree (055) as a helper, and then you need to see that calling it at every node is slow on adversarial input.
- **The best answer turns a tree problem into a string problem.** Serialising a tree so that "subtree" becomes "substring" is a reusable trick. Strong candidates explain why the serialisation needs null markers and separators.
- **The follow-up (duplicate subtrees) is about hashing structures.** Giving every distinct subtree an id is how compilers share identical expressions (hash-consing), and how build systems and Git detect unchanged trees.

**At SDE-2 level, they expect you to:** write the O(n · m) version quickly and correctly, explain its worst case, and describe the serialise-and-match approach with a linear-time matcher (KMP) or with hashing. Coding KMP from memory is a plus, not a requirement in every company; explaining it is.

## The key idea

Write each tree in **pre-order with a marker for every missing child**:

```
   4            pre-order with nulls:   4, 1, #, #, 2, #, #
  / \
 1   2

   3            3, 4, 1, #, #, 2, #, #, 5, #, #
  / \               └──────────────────┘
 4   5              the [4, 1, 2] subtree is this exact slice
/ \
1  2
```

Two facts make this work:

1. **The encoding is unambiguous.** Because every missing child is written down, you can rebuild exactly one tree from it. So equal encodings mean equal trees.
2. **A subtree is one contiguous slice.** Pre-order writes a node, then its whole left subtree, then its whole right subtree, with nothing in between. And a slice that starts at a node and is a complete encoding must be exactly that node's subtree.

So `sub` is a subtree of `root` exactly when `encode(sub)` occurs as a contiguous slice of `encode(root)`. That's a pattern search, which **KMP** (Knuth-Morris-Pratt) does in O(n + m).

Use arrays of tokens, not one string. Joining values into a string without separators makes `[12]` contain `"2"`. Arrays compare token by token, so that can't happen.

## How to recognise this pattern

Clues that point to "serialise, then match or hash":

- You must find a **structure inside a larger structure** (tree in tree, pattern in text, subgraph shape).
- The brute force compares at every position, and each comparison can be long.
- You need to **group identical structures** (duplicates, isomorphic subtrees).

Other problems that use it: **KMP Pattern Search (144)**, **Repeated DNA Sequences (145)** (hashing fixed-length windows), **Serialize and Deserialize Binary Tree**, **Find Duplicate Subtrees** (this L3), **Group Anagrams** (canonical keys).

## Approaches

**1. Brute force: O(n · m) time, O(h) stack.** At every node of `root`, run `isSameTree(node, sub)`.

```
isSubtree(root, sub) = sub is null
  or (root not null and (same(root, sub) or isSubtree(root.left, sub) or isSubtree(root.right, sub)))
```

Usually fast because `same` fails at the first differing value. The worst case is when most nodes hold the same value, as in the L2 test.

**2. Compare only nodes with the right height: O(n + m) on average.** Compute every node's height once; only call `same` on nodes whose height equals `height(sub)`. Nodes with equal heights don't overlap much, so this is fast in practice. A nice intermediate answer.

**3. Serialise plus KMP: O(n + m) time and space.** The reference solution.

**4. Merkle hashing: O(n + m) expected.** Hash each subtree from `(val, hash(left), hash(right))`. Compare `hash(sub)` with every node's hash, and confirm a hash match with `same` to rule out collisions.

**How to talk through it:** "The direct approach checks same-tree at every node: O(n times m) worst case, which happens when values repeat a lot. To do better, I'll serialise both trees in pre-order with null markers. That encoding is unique per tree, and any subtree is a contiguous block in it, so the question becomes a substring search. KMP does that in linear time. I'll use token arrays rather than a string, so 12 can't match 2."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Subtree check | Any correct method; the null-marker encoding avoids the "12 contains 2" trap. |
| L2 | O(n + m), deep trees | Iterative pre-order with a stack, then KMP over token arrays. |
| L3 | Duplicate subtrees | Give each distinct subtree a small id from `(val, leftId, rightId)`. Each key is constant-size, so the pass is O(n). |

### Why ids instead of full serialisations in L3

The common solution builds the full string for every subtree and counts strings in a map. Each string is as long as its subtree, so the total length is O(n²) on a chain. Instead, give each distinct subtree an integer id. A node's key is its value plus its children's ids, for example `"4,0,0"` for a leaf, where 0 means "no child". Equal keys mean equal subtrees (by induction from the leaves up), and each key is a few characters long. When an id's count reaches exactly 2, record that node, so each duplicated shape is reported once.

### What KMP is doing

KMP pre-computes, for each prefix of the pattern, the longest proper prefix that is also a suffix (the `fail` table). When a mismatch happens after matching `k` tokens, it doesn't restart from scratch; it continues from `fail[k - 1]`, because those tokens are already known to match. The text pointer never moves backwards, so the search is O(n + m). See question 144 for a full walkthrough.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function serialize(root: TreeNode | null): (number | null)[] {
  const out: (number | null)[] = [];
  const stack: (TreeNode | null)[] = [root];
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (node === null) { out.push(null); continue; }
    out.push(node.val);
    stack.push(node.right, node.left);           // left is popped first: pre-order
  }
  return out;
}

export function isSubtree(root: TreeNode | null, sub: TreeNode | null): boolean {
  if (sub === null) return true;
  if (root === null) return false;
  return contains(serialize(root), serialize(sub));   // KMP over token arrays
}

// findDuplicateSubtrees, for each node with children processed first:
const key = `${node.val},${l},${r}`;                  // l, r = child ids, 0 for null
let id = idByKey.get(key);
if (id === undefined) { id = idByKey.size + 1; idByKey.set(key, id); }
const count = (seen.get(id) ?? 0) + 1;
seen.set(id, count);
if (count === 2) result.push(node);                   // report each shape once
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `isSubtree` (brute force) | O(n · m) worst case | O(h) |
| `isSubtree` (serialise + KMP) | O(n + m) | O(n + m) for the encodings and the `fail` table |
| `findDuplicateSubtrees` (ids) | O(n) | O(n) |
| `findDuplicateSubtrees` (full strings) | O(n²) worst case | O(n²) worst case |

## Common mistakes

1. **Serialising without null markers.** Pre-order `[1, 2]` is the same whether 2 is a left or right child. The encoding must record gaps.
2. **Serialising without separators**, or using `String.includes` on a joined string. `"12"` contains `"2"`. Use token arrays, or wrap each token (`",12,"`).
3. **Treating "same values somewhere" as a match.** The match must include every descendant (the second example).
4. **Relying on `String.prototype.indexOf` for a guaranteed bound.** It's fast in practice, but the language doesn't promise linear time, so say "KMP" or "Z-algorithm" if asked about the worst case.
5. **Hash matching without a confirmation check.** Two different subtrees can share a hash. Either use a strong hash and accept a tiny risk, or confirm with `isSameTree`.
6. **In L3, reporting a shape once for every extra occurrence.** Push the node only when its count becomes exactly 2.
7. **In L3, building full strings for every subtree** and calling it O(n).

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic true example | The basic match. |
| match must include all descendants | Mistake 3. |
| 12 is not 2; partial shapes | Mistakes 1 and 2. |
| empty and whole-tree cases | Base cases and the "empty is a subtree" rule. |
| 400 random pairs vs the brute force | Real subtrees, damaged copies, and small random trees with only 3 distinct values, so near-misses are common. |
| 50,000 vs 100,000 chain of 1s, ending 2 | The brute force's worst case; O(n + m) and no recursion. |
| same, with a match at the bottom | The matcher must find a match that starts deep in the text. |
| side of the bottom node differs | Null markers distinguish left from right. |
| perfect trees of zeros | A large, wide input; and a bigger `sub` can't fit. |
| L3 classic example | Two shapes, one of them occurring three times. |
| L3 perfect tree of zeros | Exactly one node per shape (mistake 6). |
| L3 none, empty, single | Base cases. |
| L3 same values, different shapes | Ids include structure, not just values. |
| L3 300 random trees vs full-string reference | Broad correctness of the id scheme. |

## How to test

```bash
cd practice/dsa
npm test -- 056
npx vitest 056                  # watch mode
npx vitest run 056 -t "L2"      # one level
npm run test:solution -- 056
```

## Follow-up questions to expect

- **"Can you do it without the extra O(n) memory?"** The brute force uses only O(h). The height-filter idea (approach 2) also needs only heights, which you can compute on the fly. The linear-time methods need the encodings or hashes.
- **"How would you hash a subtree?"** Combine the value and the children's hashes with a good mixing function, for example a polynomial hash modulo a large prime, or a cryptographic hash such as SHA-256 if collisions must be practically impossible. This is a **Merkle tree**: Git stores directories this way, so an unchanged directory has an unchanged hash and is never re-uploaded.
- **"Where is duplicate-subtree detection used?"** Compilers use it to spot identical expressions and compute them once (common subexpression elimination). Code-clone detectors find copy-pasted code by hashing syntax-tree subtrees. Structural sharing in immutable data structures stores identical subtrees once.
- **"The big tree changes often, and you get many `sub` queries."** Store a hash on each node and keep a map from hash to nodes. An update changes hashes only on the path to the root, O(h). Each query becomes a hash lookup plus a confirmation.
- **"What about matching an N-ary tree, like a DOM tree?"** The same encoding works if you mark where each child list ends (for example, an "up" token after the last child). Then KMP or hashing applies unchanged. CSS selector engines and XPath do simpler, local versions of this kind of matching.
