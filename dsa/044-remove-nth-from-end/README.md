# 044 · Remove Nth Node From End

**Topic:** linked list, two pointers · **Asked at:** Amazon, Meta, Microsoft, Bloomberg, PhonePe

Delete the node that is `n` places from the end of a singly linked list (`n = 1` is the last node) and return the head. Counting the length first is easy. The interview version asks you to do it in **one pass**, with two pointers that stay a fixed distance apart. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 044                  # your code
npm run test:solution -- 044     # the reference solution
```

### Given (already written in `src/index.ts`)

```ts
class ListNode { val: number; next: ListNode | null; constructor(val = 0, next: ListNode | null = null) }
function fromArray(values: number[]): ListNode | null   // [] gives null
function toArray(head: ListNode | null): number[]
```

**Constraints:** up to 300,000 nodes in a list, and streams of up to 2,000,000 items. Values are safe integers.

---

## L1 · Remove the n-th node from the end

```ts
export function removeNthFromEnd(head: ListNode | null, n: number): ListNode | null;
```

- `n = 1` means the last node, and `n = length` means the head. Return the head of the resulting list, which may be `null` if you removed the only node.
- Unlink the node. Every other node object stays in the list, in order (the tests check identity).
- `n` must be an integer with `1 <= n <= length`. Otherwise throw a `RangeError` **and leave the list unchanged**. An empty list always throws.

```ts
toArray(removeNthFromEnd(fromArray([1, 2, 3, 4, 5]), 2));  // [1, 2, 3, 5]
toArray(removeNthFromEnd(fromArray([1, 2, 3, 4, 5]), 5));  // [2, 3, 4, 5]
removeNthFromEnd(fromArray([1]), 1);                       // null
removeNthFromEnd(fromArray([1, 2, 3]), 4);                 // throws RangeError
```

## L2 · One pass over a read-once sequence

The one-pass idea matters most when you **can't** go back: a log stream, a network socket, a generator. Add:

```ts
export function kthFromEnd<T>(source: Iterable<T>, k: number): T;
```

- Return the item that is `k` places from the end (`k = 1` is the last item).
- You may iterate `source` **only once**. The tests pass a one-shot iterable that throws if you start a second loop over it, so "count first, then read again" fails. (Copying everything into an array would get past that check, but it breaks the memory rule below.)
- **O(k) memory**, not O(length). Keep only what you need. The tests stream 2,000,000 numbers with `k = 10`.
- Throw a `RangeError` if `k` is not an integer `>= 1`, or if the sequence has fewer than `k` items.

```ts
kthFromEnd([1, 2, 3, 4, 5], 2);   // 4
kthFromEnd('hello', 3);           // 'l'
kthFromEnd([1, 2, 3], 4);         // throws RangeError
```

Also, `removeNthFromEnd` must run in linear time on 300,000 nodes.

## L3 · Swap the k-th node from the start and from the end

```ts
export function swapNodes(head: ListNode | null, k: number): ListNode | null;
```

- Swap the k-th node from the start with the k-th node from the end, and return the new head.
- **Swap the nodes themselves by relinking**, not their values. The tests check node identity.
- When both positions are the same node (the middle of an odd-length list), nothing changes. Handle adjacent nodes, and `k = 1` (head and tail).
- `k` must be an integer with `1 <= k <= length`, or throw a `RangeError`.

```ts
toArray(swapNodes(fromArray([1, 2, 3, 4, 5]), 2));  // [1, 4, 3, 2, 5]
toArray(swapNodes(fromArray([1, 2, 3, 4, 5]), 1));  // [5, 2, 3, 4, 1]
toArray(swapNodes(fromArray([1, 2, 3, 4]), 2));     // [1, 3, 2, 4]   (adjacent)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
