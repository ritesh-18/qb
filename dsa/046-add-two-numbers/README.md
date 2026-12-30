# 046 · Add Two Numbers

**Topic:** linked list · **Asked at:** Amazon, Microsoft, Bloomberg, Adobe, Flipkart

A big non-negative integer is stored as a linked list with one decimal digit per node. Add (and later multiply) two such numbers, producing the answer as a new list. Numbers can be far longer than `Number` or even sensible `BigInt` use, so you work digit by digit. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 046                  # your code
npm run test:solution -- 046     # the reference solution
```

### Given (already written in `src/index.ts`)

```ts
class ListNode { val: number; next: ListNode | null; constructor(val = 0, next: ListNode | null = null) }
function fromArray(values: number[]): ListNode | null   // [] -> null
function toArray(head: ListNode | null): number[]        // throws after 10,000,000 nodes
```

### Input rules (all levels)

- Each list is non-empty and holds digits `0` to `9`.
- No leading zeros, except the number zero itself, which is the single node `[0]`.
- Your result must follow the same rules: no leading zeros, and zero is `[0]`.
- **Never change the input lists.** Build the result from new nodes.

---

## L1 · Digits stored least-significant first

```ts
export function addTwoNumbers(a: ListNode | null, b: ListNode | null): ListNode | null;
```

The head holds the ones digit, the next node the tens digit, and so on.

```ts
// 342 + 465 = 807
toArray(addTwoNumbers(fromArray([2, 4, 3]), fromArray([5, 6, 4])));   // [7, 0, 8]
// 9999 + 1 = 10000
toArray(addTwoNumbers(fromArray([9, 9, 9, 9]), fromArray([1])));      // [0, 0, 0, 0, 1]
// 0 + 0
toArray(addTwoNumbers(fromArray([0]), fromArray([0])));                // [0]
```

- The lists may have different lengths.
- A carry left over at the end becomes one extra node.
- Target: O(max(m, n)) time.

## L2 · Digits stored most-significant first

```ts
export function addTwoNumbersForward(a: ListNode | null, b: ListNode | null): ListNode | null;
```

Now the head holds the **most** significant digit, the way you'd write the number on paper.

```ts
toArray(addTwoNumbersForward(fromArray([7, 2, 4, 3]), fromArray([5, 6, 4])));  // [7, 8, 0, 7]   (7243 + 564)
toArray(addTwoNumbersForward(fromArray([9, 9]), fromArray([1])));              // [1, 0, 0]
```

- You may **not** reverse the input lists in place (they must be unchanged afterwards).
- **No recursion.** The tests add two 100,000-digit numbers, which would overflow the call stack.
- O(m + n) time. Under 1.5 s for 100,000 digits.

## L3 · Multiply

```ts
export function multiplyTwoNumbers(a: ListNode | null, b: ListNode | null): ListNode | null;
```

Digits are least-significant first again (as in L1). Return `a × b`.

```ts
toArray(multiplyTwoNumbers(fromArray([3, 2, 1]), fromArray([6, 5, 4])));  // [8, 8, 0, 6, 5]   (123 × 456 = 56088)
toArray(multiplyTwoNumbers(fromArray([9, 9, 9]), fromArray([0])));         // [0]
```

- No leading zeros in the result: `999 × 0` is `[0]`, not `[0, 0, 0]`.
- O(m × n) time is fine (grade-school multiplication).

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
