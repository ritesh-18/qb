# 047 · Linked List Cycle (and cycle start)

**Topic:** fast & slow pointers · **Asked at:** Amazon, Microsoft, Google, Goldman Sachs, Paytm

A singly linked list might loop back on itself: some node's `next` points to an earlier node, so walking the list never ends. Detect that, find where the loop begins, and then apply the same idea to any function that's applied over and over. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 047                  # your code
npm run test:solution -- 047     # the reference solution
```

### Given (already written in `src/index.ts`)

```ts
class ListNode { val: number; next: ListNode | null; constructor(val = 0, next: ListNode | null = null) }
function fromArray(values: number[]): ListNode | null
function toArray(head: ListNode | null): number[]          // throws on a cycle (after 10,000,000 nodes)
function fromArrayWithCycle(values: number[], pos: number): ListNode | null
// links the last node back to the node at index pos; pos = -1 means no cycle; bad pos → RangeError
```

Node values can repeat, so you must compare **nodes** (`===`), never values.

---

## L1 · Is there a cycle?

```ts
export function hasCycle(head: ListNode | null): boolean;
```

```ts
hasCycle(fromArrayWithCycle([3, 2, 0, -4], 1));  // true   (-4 points back to 2)
hasCycle(fromArrayWithCycle([1], 0));            // true   (a node pointing to itself)
hasCycle(fromArray([1, 2, 3]));                  // false
hasCycle(null);                                  // false
```

## L2 · Where does the cycle start?

```ts
export function detectCycle(head: ListNode | null): ListNode | null;
```

- Return the **node** where the cycle begins: the first node you reach twice when walking from `head`. Return `null` if there's no cycle.
- **O(1) extra space.** No `Set` of visited nodes.
- **Don't modify the list**, not even temporarily, and don't add properties to nodes. The tests freeze every node with `Object.freeze`, so any write throws.
- O(n) time. A 200,000-node list must finish in well under 1.5 s.

```ts
const head = fromArrayWithCycle([3, 2, 0, -4], 1);
detectCycle(head) === head.next;   // true
```

## L3 · Cycle in an iterated function

```ts
export function findCycle(f: (x: number) => number, x0: number): { mu: number; lambda: number };
```

Think of the sequence `x0, f(x0), f(f(x0)), ...` as a linked list where "next" is `f`. `f` is a pure function whose values come from a finite set, so the sequence must eventually repeat.

- `mu` is the index of the first value that's part of the cycle (the length of the tail before the loop).
- `lambda` is the length of the cycle.
- Use O(1) extra space and call `f` at most about `6 × (mu + lambda)` times. Don't store the values you've seen.

```ts
findCycle((x) => (x + 1) % 5, 0);   // { mu: 0, lambda: 5 }
findCycle(() => 4, 9);              // { mu: 1, lambda: 1 }   9, 4, 4, 4, ...
const t = [6, 6, 0, 1, 4, 3, 3, 4, 0];
findCycle((x) => t[x], 0);          // { mu: 1, lambda: 3 }   0, [6, 3, 1], 6, ...
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
