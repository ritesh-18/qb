# 043 · Reorder List

**Topic:** linked list · **Asked at:** Amazon, Meta, Microsoft, Uber, Swiggy

Rearrange a singly linked list so it alternates between the front and the back: first node, last node, second node, second-to-last node, and so on. You can't walk a singly linked list backwards, so the trick is to combine three smaller list skills: find the middle, reverse a half, and weave two lists together. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 043                  # your code
npm run test:solution -- 043     # the reference solution
```

### Given (already written in `src/index.ts`)

```ts
class ListNode { val: number; next: ListNode | null; constructor(val = 0, next: ListNode | null = null) }
function fromArray(values: number[]): ListNode | null   // [] gives null
function toArray(head: ListNode | null): number[]
```

**Constraints:** up to 300,001 nodes. Values are safe integers and may repeat or be negative.

---

## L1 · Reorder

```ts
export function reorderList(head: ListNode | null): void;
```

- If the list is `L0 → L1 → L2 → ... → Ln`, change it into `L0 → Ln → L1 → Ln-1 → L2 → Ln-2 → ...`.
- Modify the list **in place**. The first node stays first, so the function returns nothing. The tests read the result through the original `head`.
- An empty list, one node or two nodes: nothing changes. `null` must not throw.

```ts
const head = fromArray([1, 2, 3, 4, 5]);
reorderList(head);
toArray(head);   // [1, 5, 2, 4, 3]

const h2 = fromArray([1, 2, 3, 4]);
reorderList(h2);
toArray(h2);     // [1, 4, 2, 3]
```

## L2 · Relink nodes, O(1) extra space

Same function, with stricter rules:

- **Move nodes, don't swap values.** The tests check that the node objects themselves are in the new order.
- The last node of the result must have `next === null`. A leftover pointer from the old order creates a cycle.
- **O(1) extra space**: no array of nodes, no stack, no recursion. The tests reorder 300,001 nodes in under 1.5 seconds.

## L3 · Undo it

```ts
export function unreorderList(head: ListNode | null): void;
```

- The input is a list that `reorderList` produced. Put it back into the original order, in place, relinking the same nodes.
- O(n) time and O(1) extra space.
- For any list, `reorderList(h); unreorderList(h);` must leave exactly the original nodes in the original order.

```ts
const head = fromArray([1, 5, 2, 4, 3]);
unreorderList(head);
toArray(head);   // [1, 2, 3, 4, 5]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
