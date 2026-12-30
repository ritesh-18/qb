# 045 · Copy List With Random Pointer

**Topic:** linked list, hashing · **Asked at:** Amazon, Meta, Microsoft, Bloomberg, Oracle

Each node in this linked list has the usual `next` pointer and a second pointer, `random`, which can point to any node in the list or be `null`. Make a **deep copy**: brand-new nodes with the same values, where every `next` and `random` in the copy points to the matching copied node. The hard part is that a `random` pointer can point forwards to a node you haven't copied yet. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 045                  # your code
npm run test:solution -- 045     # the reference solution
```

### Given (already written in `src/index.ts`)

```ts
class RandomNode { val: number; next: RandomNode | null; random: RandomNode | null;
                   constructor(val = 0, next = null, random = null) }

// Build and read lists as [value, randomIndex] pairs. randomIndex is a 0-based position, or null.
function fromPairs(pairs: [number, number | null][]): RandomNode | null
function toPairs(head: RandomNode | null): [number, number | null][]   // throws if a random pointer leaves the list

class RandomTreeNode { val: number; left; right; random: RandomTreeNode | null;
                       constructor(val = 0, left = null, right = null, random = null) }

// Pre-order description: [val, leftIndex, rightIndex, randomIndex] per node. Equal descriptions = identical trees.
function describeTree(root: RandomTreeNode | null): [number, number | null, number | null, number | null][]
```

**Constraints:** up to 200,000 list nodes and 100,000 tree nodes (the tree may be a single 100,000-deep path). Values may repeat, so you can't find a node by its value.

---

## L1 · Deep copy

```ts
export function copyRandomList(head: RandomNode | null): RandomNode | null;
```

- Return the head of a new list with the same values and the same shape of `next` and `random` pointers.
- **No node of the copy may be a node of the original**, and no pointer in the copy may point into the original.
- `null` returns `null`. A node whose `random` points to itself must, in the copy, point to its own copy.

```ts
const head = fromPairs([[7, null], [13, 0], [11, 4], [10, 2], [1, 0]]);
toPairs(copyRandomList(head));   // [[7, null], [13, 0], [11, 4], [10, 2], [1, 0]]
```

## L2 · No map, and leave the original as it was

Same function, with stricter rules:

- **O(1) extra space** apart from the new nodes themselves: no `Map` or array from original nodes to copies. (The tests can't measure memory, so this one is on your honour. It's the version interviewers ask for.)
- **No recursion.** The tests copy 200,000 nodes in under 1.5 seconds.
- You may change the original temporarily, but when you return, every original node must have exactly its old `val`, `next` and `random`. The tests check this.

## L3 · Copy a tree with random pointers

```ts
export function copyRandomTree(root: RandomTreeNode | null): RandomTreeNode | null;
```

- Same idea for a binary tree: each node has `left`, `right` and `random`, and `random` can point to any node in the tree or be `null`.
- Return a deep copy: `describeTree(copy)` must equal `describeTree(root)`, and no copied node may be an original node.
- Don't change the original tree.
- Must handle a tree that is a single path 100,000 nodes deep, so don't recurse once per level.

```ts
//      1            random: 1 → 3, 2 → 2 (itself), 3 → null
//     / \
//    2   3
describeTree(copyRandomTree(root));  // [[1, 1, 2, 2], [2, null, null, 1], [3, null, null, null]]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
