# 041 · Reverse Linked List

**Topic:** linked list · **Asked at:** Amazon, Microsoft, Google, Meta, Adobe, Flipkart, and many phone screens

You get the head of a singly linked list. Turn the list around so the last node comes first, and return the new head. It looks like a warm-up, but the same three-pointer move appears inside many harder list problems (043, 050), so it's worth getting perfect. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 041                  # your code
npm run test:solution -- 041     # the reference solution
```

### Given (already written in `src/index.ts`)

```ts
class ListNode { val: number; next: ListNode | null; constructor(val = 0, next: ListNode | null = null) }
function fromArray(values: number[]): ListNode | null   // [] gives null
function toArray(head: ListNode | null): number[]
```

**Constraints:** up to 300,000 nodes. Values are any safe integers, and may repeat or be negative.

---

## L1 · Reverse the whole list

```ts
export function reverseList(head: ListNode | null): ListNode | null;
```

- Return the head of the reversed list. An empty list (`null`) returns `null`.
- **Relink the existing nodes.** Don't create new nodes or copy values: the tests check that the returned nodes are the same objects, in the opposite order, and that the old head now ends the list (`next === null`).

```ts
toArray(reverseList(fromArray([1, 2, 3, 4, 5])));  // [5, 4, 3, 2, 1]
toArray(reverseList(fromArray([1, 2])));           // [2, 1]
reverseList(null);                                 // null
```

## L2 · Iterative, O(1) extra space, and a sub-range in one pass

1. `reverseList` must work on 300,000 nodes in well under 1.5 seconds. A recursive version would need 300,000 nested calls and overflow the call stack, so write it with a loop and a constant number of variables.

2. Add `reverseBetween`:

```ts
export function reverseBetween(head: ListNode | null, left: number, right: number): ListNode | null;
```

- Positions are 1-indexed and inclusive. Reverse only the nodes from position `left` to position `right`, and leave the rest alone.
- **One pass, O(1) extra space**, relinking nodes (no copying values, no arrays of nodes).
- `left` must be an integer `>= 1`, and `right` an integer `>= left`. Otherwise throw a `RangeError`.
- If `right` is past the end, reverse up to the last node. If `left` is past the end, return the list unchanged.

```ts
toArray(reverseBetween(fromArray([1, 2, 3, 4, 5]), 2, 4));   // [1, 4, 3, 2, 5]
toArray(reverseBetween(fromArray([1, 2, 3, 4, 5]), 4, 99));  // [1, 2, 3, 5, 4]
reverseBetween(fromArray([1, 2, 3]), 3, 2);                  // throws RangeError
```

## L3 · Palindrome check in O(1) extra space

```ts
export function isPalindrome(head: ListNode | null): boolean;
```

- Return `true` if the values read the same forwards and backwards. An empty list and a one-node list are palindromes.
- O(n) time and **O(1) extra space**: no array copy of the values, no recursion. (Hint: reversal is a tool here.)
- **The list must be unchanged afterwards**: the same node objects in the same order. The tests check this.

```ts
isPalindrome(fromArray([1, 2, 2, 1]));     // true
isPalindrome(fromArray([1, 2, 3, 2, 1]));  // true
isPalindrome(fromArray([1, 2, 3, 1]));     // false
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
