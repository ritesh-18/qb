# 065 · Serialize and Deserialize Binary Tree

**Topic:** trees (BFS or preorder DFS, encoding) · **Asked at:** Google, Meta, Amazon, LinkedIn, Uber, Microsoft

Turn a binary tree into a string, and turn that string back into the same tree. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 065                # your code
npm run test:solution -- 065   # the reference solution
```

---

## Given (already written in `src/index.ts`)

```ts
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null }
function fromArray(values: (number | null)[]): TreeNode | null  // level order, null = no node
function toArray(root: TreeNode | null): (number | null)[]      // the inverse; the tests compare trees with it
```

## L1 · Round trip

```ts
export function serialize(root: TreeNode | null): string
export function deserialize(data: string): TreeNode | null
```

- **You choose the format.** The only rule: `deserialize(serialize(tree))` must build a tree with exactly the same shape and values (checked with `toArray`).
- Values are any safe integers, including negatives, `Number.MIN_SAFE_INTEGER` and `Number.MAX_SAFE_INTEGER`. Values can repeat, so the shape must be encoded explicitly.
- The empty tree must round-trip to `null`.
- `deserialize` builds **new** nodes; it must not return the original tree.
- `deserialize` only has to accept strings produced by your own `serialize`.

```ts
const root = fromArray([1, 2, 3, null, null, 4, 5]);
const s = serialize(root);         // for example "1,2,3,#,#,4,5"
toArray(deserialize(s));           // [1, 2, 3, null, null, 4, 5]
```

## L2 · O(n), and no recursion

Both functions must be O(n):

- a random 200,000-node tree round-trips in well under 1.5 s,
- a tree 100,000 levels deep (a chain or a zigzag) must work, so don't recurse,
- the string's length grows linearly with the number of nodes.

Watch out for hidden O(n²) costs: repeated `str += …` inside nested loops is usually fine in V8, but `array.shift()` in a loop and re-splitting the string are not.

## L3 · A compact format for BSTs

When the tree is a **binary search tree** with distinct values, the null markers are unnecessary.

```ts
export function serializeBST(root: TreeNode | null): string    // preorder values joined by ",", "" when empty
export function deserializeBST(data: string): TreeNode | null  // rebuild the exact BST, O(n)
```

The format is fixed so the tests can check it: **preorder values joined by commas, with no spaces and no null markers**. `deserializeBST` must be O(n) (not O(n log n) or O(n²) repeated inserts) and handle 100,000-deep BSTs.

```ts
serializeBST(fromArray([5, 3, 8, 1, 4]));  // "5,3,1,4,8"
toArray(deserializeBST("10,20,15,30"));    // [10, null, 20, 15, 30]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
