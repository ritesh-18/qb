# 049 · Merge K Sorted Lists

**Topic:** linked list + heap · **Asked at:** Amazon, Google, Meta, Microsoft, Uber, LinkedIn

You have `k` linked lists, each already sorted in ascending order. Combine them into one sorted list. Then do the same for streams of values that arrive one at a time and might never end. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 049                  # your code
npm run test:solution -- 049     # the reference solution
```

### Given (already written in `src/index.ts`)

```ts
class ListNode { val: number; next: ListNode | null; constructor(val = 0, next: ListNode | null = null) }
function fromArray(values: number[]): ListNode | null
function toArray(head: ListNode | null): number[]
```

---

## L1 · Merge k sorted lists

```ts
export function mergeKLists(lists: (ListNode | null)[]): ListNode | null;
```

- Each list is sorted ascending. Any list may be `null` (empty). `lists` itself may be empty.
- Return the head of one ascending list that contains every node.
- **Relink the existing nodes.** Don't create new nodes for the values (a dummy head node of your own is fine, as long as it's not in the result).
- Values can be negative and can repeat. Equal values may come out in any order.

```ts
const lists = [fromArray([1, 4, 5]), fromArray([1, 3, 4]), fromArray([2, 6])];
toArray(mergeKLists(lists));   // [1, 1, 2, 3, 4, 4, 5, 6]
mergeKLists([]);               // null
mergeKLists([null, null]);     // null
```

## L2 · O(N log k)

Same function. `N` is the total number of nodes.

- **O(N log k) time, O(k) extra space.**
- The tests merge 10,000 lists of 20 nodes in under 1.5 s. Merging the lists one by one into a growing result costs about `N × k / 2` = 10^9 steps, which is far too slow.
- Also handles 50,000 lists that are almost all `null`.

## L3 · Lazy merge of sorted streams

```ts
export function* mergeSortedStreams(streams: Iterable<number>[]): Generator<number>;
```

Each input is an iterable (array, generator, anything with `[Symbol.iterator]`) of ascending numbers. It may be **infinite**.

- Yield every value from every stream, in ascending order. When values are equal, yield the one from the stream with the smaller index first.
- **Be lazy.** Pull nothing until the caller asks for the first value. After that, read from a stream only when you need its next value: when you've yielded `m` values, you must have pulled at most `m + k` values in total.
- Empty streams are fine. With no streams, yield nothing.

```ts
function* multiples(step: number) { for (let v = step; ; v += step) yield v; }
const merged = mergeSortedStreams([multiples(3), multiples(5), multiples(7)]);
// first 10 values: 3, 5, 6, 7, 9, 10, 12, 14, 15, 15
[...mergeSortedStreams([[1, 4, 7], [], [2, 5]])];   // [1, 2, 4, 5, 7]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
