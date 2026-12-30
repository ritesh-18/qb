# 042 · Merge Two Sorted Lists

**Topic:** linked list · **Asked at:** Amazon, Microsoft, Apple, Google, Adobe, Paytm

You get two linked lists, and each is already sorted from smallest to largest. Join them into one sorted list by relinking the existing nodes, and return its head. This is the merge step of merge sort, and it comes back in Merge K Sorted Lists (049) and in external sorting. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 042                  # your code
npm run test:solution -- 042     # the reference solution
```

### Given (already written in `src/index.ts`)

```ts
class ListNode { val: number; next: ListNode | null; constructor(val = 0, next: ListNode | null = null) }
function fromArray(values: number[]): ListNode | null   // [] gives null
function toArray(head: ListNode | null): number[]
```

**Constraints:** each list has up to 200,000 nodes. Values are safe integers and can be negative or repeated.

---

## L1 · Merge

```ts
export function mergeTwoLists(a: ListNode | null, b: ListNode | null): ListNode | null;
```

- Both inputs are sorted ascending (either may be `null`). Return one ascending list that contains every node from both.
- If both are empty, return `null`.

```ts
toArray(mergeTwoLists(fromArray([1, 2, 4]), fromArray([1, 3, 4])));  // [1, 1, 2, 3, 4, 4]
toArray(mergeTwoLists(null, fromArray([0])));                        // [0]
mergeTwoLists(null, null);                                           // null
```

## L2 · Reuse nodes, stable, iterative

Same function, with stricter rules:

- **Reuse the input nodes.** Don't create new nodes for the values (a single dummy helper node is fine). Every input node appears in the result exactly once.
- **Stable:** when a node in `a` and a node in `b` have the same value, the node from `a` comes first. This is what makes merge sort stable in L3.
- **Iterative, O(1) extra space.** The tests merge two lists of 200,000 nodes each. A recursive merge would need about 400,000 nested calls and overflow the stack.

```ts
// a = [1, 2, 2], b = [2, 3]
// result nodes: a1, a2(2), a3(2), b1(2), b2(3)
```

## L3 · Sort a linked list

```ts
export function sortList(head: ListNode | null): ListNode | null;
```

- Sort an **unsorted** list ascending and return the new head.
- **O(n log n) time.** The tests sort 200,000 random nodes in under 1.5 seconds, which rules out insertion sort or selection sort (O(n²)).
- **Stable** (equal values keep their original order) and **reuse the nodes** (the tests check node identity). Don't copy values into an array and sort that.
- Recursion is allowed here as long as its depth is O(log n).

```ts
toArray(sortList(fromArray([4, 2, 1, 3])));      // [1, 2, 3, 4]
toArray(sortList(fromArray([-1, 5, 3, 4, 0])));  // [-1, 0, 3, 4, 5]
sortList(null);                                  // null
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
