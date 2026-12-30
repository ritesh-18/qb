# 065 · Serialize and Deserialize Binary Tree: Solution and analysis

## Why interviewers ask this

- **It is open-ended on purpose.** You choose the format, so the interviewer sees how you make and justify design decisions: level order or preorder, how to mark missing children, what separator to use, and how to keep it unambiguous.
- **It's real engineering.** Every time a tree crosses a process boundary it is serialised: JSON for a DOM-like structure, protobuf for an abstract syntax tree, a B-tree page written to disk, a game's scene graph saved to a file. Getting the encoding unambiguous and linear-time is the whole job.
- **It hides performance traps.** `array.shift()` in a loop, recursion on deep trees, and slicing strings can quietly make an elegant solution O(n²) or crash it.

**At SDE-2 level, they expect you to:** pick a format and explain why it is unambiguous, write both functions cleanly in about 20 minutes, and discuss the BST optimisation and real-world formats when asked.

## The key idea

A traversal alone can't describe a tree, because different shapes give the same sequence. Add a marker for every **missing child**, and one traversal is enough.

```
      1
     / \
    2   3          level order with "#" for gaps:  1,2,3,#,#,4,5
       / \         preorder with "#" for gaps:     1,2,#,#,3,4,#,#,5,#,#
      4   5
```

**Level order (BFS)** is what the reference uses: write nodes in BFS order, pushing both children (including nulls) for every real node; trim trailing `#`. To decode, read tokens two at a time and attach them as the left and right children of the next real node in a queue. Both directions are iterative, so depth doesn't matter.

**Preorder (DFS)** is the other common choice: `node, left subtree, right subtree`, with `#` for null. It is very short to write recursively. Decoding reads tokens in order with a pointer.

**For a BST** (L3), the ordering itself tells you where each value goes, so plain preorder with no markers is enough. Decoding with a stack is O(n).

## How to recognise this pattern

- "Encode a structure so it can be rebuilt" → a traversal plus markers for the structure (nulls, child counts, brackets).
- "Rebuild from a traversal" → a pointer or queue moving forward through the tokens; never search the input.
- Related problems: **Construct Tree from Preorder and Inorder** (063), **Serialize and Deserialize N-ary Tree** (write the child count after each value), **Encode and Decode Strings** (length-prefixing), **Verify Preorder Serialization of a Binary Tree** (count open slots).

## Approaches

**1. Brute force: nested structure (JSON).** `JSON.stringify` of `{v, l, r}` objects works and is easy to explain, but it's verbose and `JSON.stringify` recurses, so it fails on very deep trees. Mention it as the "I'd use a library in production" answer.

**2. Recursive preorder with `#`.** Short and clear:

```ts
const ser = (n) => (n ? `${n.val},${ser(n.left)},${ser(n.right)}` : '#');
const des = (tokens) => { let i = 0; const go = () => { const t = tokens[i++]; if (t === '#') return null; const n = new TreeNode(+t); n.left = go(); n.right = go(); return n; }; return go(); };
```

O(n), but the recursion depth is the tree height, so it fails on a 100,000-deep chain. Building strings with nested template literals can also copy a lot on deep trees.

**3. Iterative level order (the reference).** O(n) time, O(n) space for the queue and tokens, works at any depth.

**How to talk through it:** "A traversal alone is ambiguous, so I'll mark missing children. I'll use level order because it's iterative both ways and matches the LeetCode display format." Then mention that preorder is a fine alternative and that for a BST you can drop the markers.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Round trip any tree | Level order with `#` for null, comma separated, trailing `#` trimmed. |
| L2 | O(n), 100k-deep trees | BFS with a read pointer (`head++`) instead of `queue.shift()`. Tokens are collected in an array and joined once. |
| L3 | Compact BST format | Preorder only. Decode with a stack: smaller value → left child of the top; larger value → pop while the top is smaller, attach as the right child of the last popped node. |

### Why the L3 decoder is O(n)

Each node is pushed once and popped at most once. The naive alternative, inserting each value into a BST from the root, is O(n log n) on balanced trees and O(n²) on a sorted chain. Another O(n) option is recursion with bounds (`build(low, high)` consumes the next value only if it's in range), but that recurses to the tree's depth.

### Choosing the separator

Numbers never contain a comma, so `,` is safe. If values were arbitrary strings you'd need escaping or **length prefixes** (`5:hello`), which is how protocols such as Redis's RESP and netstrings avoid ambiguity.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function serialize(root: TreeNode | null): string {
  const out: string[] = [];
  const queue: (TreeNode | null)[] = [root];
  for (let h = 0; h < queue.length; h++) {
    const node = queue[h] ?? null;
    if (node === null) { out.push('#'); continue; }
    out.push(String(node.val));
    queue.push(node.left, node.right);
  }
  while (out.length > 0 && out[out.length - 1] === '#') out.pop();
  return out.join(',');
}

export function deserialize(data: string): TreeNode | null {
  if (data === '') return null;
  const tokens = data.split(',');
  const make = (t: string | undefined) => (t === undefined || t === '#' ? null : new TreeNode(Number(t)));
  const root = make(tokens[0]);
  if (root === null) return null;
  const queue: TreeNode[] = [root];
  let head = 0, i = 1;
  while (i < tokens.length && head < queue.length) {
    const node = queue[head++]!;
    node.left = make(tokens[i++]);
    if (node.left) queue.push(node.left);
    node.right = make(tokens[i++]);
    if (node.right) queue.push(node.right);
  }
  return root;
}

export function deserializeBST(data: string): TreeNode | null {
  if (data === '') return null;
  const vals = data.split(',').map(Number);
  const root = new TreeNode(vals[0]!);
  const stack: TreeNode[] = [root];
  for (let i = 1; i < vals.length; i++) {
    const node = new TreeNode(vals[i]!);
    let parent = stack[stack.length - 1]!;
    if (node.val < parent.val) parent.left = node;
    else {
      while (stack.length > 0 && stack[stack.length - 1]!.val < node.val) parent = stack.pop()!;
      parent.right = node;
    }
    stack.push(node);
  }
  return root;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `serialize` / `deserialize` | O(n) | O(n) for the queue and token array |
| `serializeBST` | O(n) | O(h) stack plus the output |
| `deserializeBST` | O(n) | O(h) stack |

## Common mistakes

1. **Serialising a traversal without null markers** for a general tree. `[1, 2]` as a left child and `[1, null, 2]` as a right child give the same preorder and the same level order.
2. **`queue.shift()` in a loop.** It can be O(n) per call on large arrays. Use a read index.
3. **Recursion on deep trees.** Fine for interviews, but a 100,000-deep chain overflows the stack.
4. **Splitting on the wrong character, or leaving a trailing comma**, which produces an empty token that `Number('')` turns into `0`, silently adding a node with value 0.
5. **`parseInt` vs `Number`.** `parseInt('-0')` and `parseInt('1e21')` behave differently from `Number`. For integers that came from `String(n)`, `Number` is the exact inverse.
6. **Rebuilding the L3 BST by repeated insertion.** O(n²) on a sorted chain.
7. **Using the compact BST format on a tree with duplicates.** With equal values the decoder can't tell which side a duplicate belongs on, unless the rule for duplicates is fixed (for example "equal goes right").

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| empty tree and single node | Base cases; `serialize` always returns a string. |
| standard example | Core round trip. |
| negative and extreme values | Number parsing is exact (mistake 5). |
| all values equal | The shape is stored explicitly, not inferred from values (mistake 1). |
| builds new nodes | `deserialize` really rebuilds, it doesn't cache the original. |
| 300 random trees | Many shapes, sizes 0 to 29, compared with `toArray`. |
| random 200,000 nodes under 1.5 s | O(n) (mistake 2). |
| 100,000-deep chain and zigzag | No recursion (mistake 3). |
| output grows linearly | No exponential or quadratic padding in the format. |
| L3 exact format | Preorder, commas, no markers, `""` for empty. |
| L3 rebuild and 300 random BSTs | The stack decoder attaches every value to the right parent. |
| L3 100,000-deep chains and 200,000-node BST | O(n) and iterative (mistake 6). |

## How to test

```bash
cd practice/dsa
npm test -- 065
npx vitest 065                  # watch mode
npx vitest run 065 -t "L2"      # one level
npm run test:solution -- 065
```

## Follow-up questions to expect

- **"Make the output smaller."** Use a binary format: varint-encoded values (small numbers take one byte, as in protobuf) and a bitmap of which children exist (two bits per node). For a BST, the preorder alone (L3) already drops all markers. Compression such as gzip helps further on repetitive values.
- **"The tree has millions of nodes and doesn't fit in memory."** Stream it: write tokens as you traverse instead of building one string, and read with a streaming parser. Level order needs a queue as wide as the widest level; preorder needs a stack as deep as the tree, so pick based on the tree's shape.
- **"How do you handle versioning?"** Put a version number or a format marker at the start (`v1:`), so you can change the format later and still read old data. Protobuf handles this with field numbers.
- **"What about an N-ary tree?"** Write each value followed by its child count (`1 3 2 0 3 0 4 0`), or use brackets (`1[2,3,4]`). Decoding uses the counts to know when a node's children end.
- **"Two servers must agree the trees are identical. Do you compare strings?"** You can, if the format is canonical (one tree has exactly one string). A cheaper way is a **Merkle hash**: hash each node from its value and its children's hashes, and compare roots; this is how Git and many databases detect differences without sending everything.
