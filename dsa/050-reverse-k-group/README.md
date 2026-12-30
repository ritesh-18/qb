# 050 · Reverse Nodes in K-Group

**Topic:** linked list · **Asked at:** Microsoft, Amazon, Meta, Google, Adobe, Walmart

Take a singly linked list and reverse it in chunks: the first `k` nodes, then the next `k`, and so on. A last chunk with fewer than `k` nodes stays as it is. This is "reverse a linked list" (question 041) plus careful pointer bookkeeping at the edges of each chunk. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 050                  # your code
npm run test:solution -- 050     # the reference solution
```

### Given (already written in `src/index.ts`)

```ts
class ListNode { val: number; next: ListNode | null; constructor(val = 0, next: ListNode | null = null) }
function fromArray(values: number[]): ListNode | null
function toArray(head: ListNode | null): number[]
```

---

## L1 · Reverse each group of k

```ts
export function reverseKGroup(head: ListNode | null, k: number): ListNode | null;
```

- Split the list into consecutive groups of `k` nodes, starting from the head. Reverse the order of nodes inside every **full** group.
- If the last group has fewer than `k` nodes, leave it in its original order.
- `k` must be an integer `>= 1`, or throw a `RangeError` (even if the list is empty).
- `k = 1` returns the list unchanged. `k` larger than the list length also changes nothing.
- Return the new head.

```ts
toArray(reverseKGroup(fromArray([1, 2, 3, 4, 5]), 2));   // [2, 1, 4, 3, 5]
toArray(reverseKGroup(fromArray([1, 2, 3, 4, 5]), 3));   // [3, 2, 1, 4, 5]
toArray(reverseKGroup(fromArray([1, 2, 3]), 3));         // [3, 2, 1]
reverseKGroup(null, 2);                                  // null
reverseKGroup(fromArray([1]), 0);                        // throws RangeError
```

## L2 · Relink in place, O(1) extra space

Same function, with stricter rules:

- **Move nodes, don't swap values.** After the call, each node object still has its original `val`. The tests check node identity.
- **O(1) extra space.** No array of nodes, no recursion. The tests use 200,000 nodes with `k = 2`, which would need 100,000 nested calls if you recursed per group, enough to overflow the call stack.
- O(n) time. Every node is still in the list exactly once.

## L3 · Groups counted from the tail

```ts
export function reverseKGroupFromEnd(head: ListNode | null, k: number): ListNode | null;
```

Now form the groups starting from the **end** of the list. The short group (if any) is therefore at the **front**, and it keeps its order. Same rules as L2 (relink, O(1) extra space, `RangeError` for bad `k`).

```ts
toArray(reverseKGroupFromEnd(fromArray([1, 2, 3, 4, 5]), 2));     // [1, 3, 2, 5, 4]
toArray(reverseKGroupFromEnd(fromArray([1, 2, 3, 4, 5]), 3));     // [1, 2, 5, 4, 3]
toArray(reverseKGroupFromEnd(fromArray([1, 2, 3, 4, 5, 6]), 3));  // [3, 2, 1, 6, 5, 4]  (same as L1)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
