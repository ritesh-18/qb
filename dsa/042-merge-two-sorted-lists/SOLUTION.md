# 042 · Merge Two Sorted Lists: Solution and analysis

## Why interviewers ask this

- **It tests the dummy-node habit.** The first node of the result could come from either list. Candidates who don't use a dummy node write two or three `if` branches just to pick the head, and bugs hide there. Candidates who do use one write a clean loop. Interviewers notice the difference quickly.
- **It's the merge step of merge sort,** and it reappears everywhere: Merge K Sorted Lists (049), sorting a linked list (L3 here), external sorting of files too big for memory, and the merge step of LSM-tree databases (RocksDB, Cassandra) when they compact sorted files on disk.
- **It opens up good follow-ups**: stability, recursion versus iteration, and "now sort the whole list in O(n log n)". Each one checks whether you understand *why* the code works, not only that it does.

**At SDE-2 level, they expect you to:** write the iterative merge with a dummy node in a few minutes, explain stability and why `<=` matters, state the stack cost of the recursive version, and write merge sort on a linked list (L3) reusing your merge.

## The key idea

Keep a `tail` pointer to the last node of the result. At each step, compare the two front nodes, attach the smaller one to `tail`, and move forward in that list. When one list runs out, attach the whole other list in one step: it's already sorted.

```
 dummy                         a: 1 → 2 → 4
 tail                          b: 1 → 3 → 4

 a.val 1 <= b.val 1 → take a   dummy → 1a
 2 > 1              → take b   dummy → 1a → 1b
 2 <= 3             → take a   dummy → 1a → 1b → 2
 4 > 3              → take b   ... → 3
 4 <= 4             → take a   ... → 4a
 a is empty → tail.next = b    ... → 4a → 4b
```

The dummy node means "the result is empty" and "the result has nodes" look the same to the loop. Return `dummy.next`.

**L3** is merge sort: find the middle with slow and fast pointers, cut the list in two, sort each half recursively, and merge them with the L2 function. Linked lists suit merge sort well: you don't need the extra O(n) buffer that array merge sort needs, because merging only relinks nodes.

## How to recognise this pattern

- Two (or k) inputs that are **already sorted**, and you need one sorted output.
- "Merge", "combine", "union of sorted", "interleave in order".
- Sorting a linked list, where random access is slow, so quicksort and heapsort are awkward and merge sort is natural.

Other problems that use it: **Merge Sorted Array** (88, the array version, merging from the back), **Merge K Sorted Lists** (23, question 049), **Sort List** (148, L3 here), **Median of Two Sorted Arrays** (4, question 037, which avoids a full merge).

## Approaches

**1. Collect, sort, rebuild.** Put all values in an array, sort, build new nodes. O((n + m) log(n + m)) time, O(n + m) space. It ignores the fact that the inputs are sorted, and it creates new nodes. A fine baseline to mention in one sentence.

**2. Recursive merge.**

```ts
function merge(a, b) {
  if (!a) return b;
  if (!b) return a;
  if (a.val <= b.val) { a.next = merge(a.next, b); return a; }
  b.next = merge(a, b.next); return b;
}
```

O(n + m) time, but O(n + m) stack. Short and elegant, and it overflows on long lists (the L2 test has 400,000 nodes).

**3. Iterative with a dummy node (optimal).** O(n + m) time, O(1) extra space.

**For L3:** insertion sort on a list is O(n²). Copying values to an array and sorting is O(n log n) but doesn't reuse nodes and loses stability information about nodes. Merge sort is O(n log n) and reuses nodes. Top-down recursion has depth only log₂(200,000) ≈ 18, so the stack is not a problem. Bottom-up merge sort (merge runs of 1, then 2, then 4...) gets O(1) extra space; mention it as the follow-up.

**How to talk through it:** "Both lists are sorted, so I only ever need to compare the two front nodes. I'll use a dummy node so I don't have to special-case the head, and a `tail` pointer to append. When one list ends, I attach the rest of the other in one step. I'll do it iteratively because recursion is O(n) stack."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Correct merge, empty inputs | Dummy node plus `tail` pointer. |
| L2 | Reuse nodes, stable ties, 400k nodes | Compare with `<=` so `a` wins ties. Loop, not recursion. Attach the leftover list in O(1). |
| L3 | Sort an unsorted list | Merge sort: split with slow/fast, sort halves, merge with the L2 function. |

**Why does `<=` matter?** With `<`, an equal value from `b` goes first. The merge is still sorted, but it's no longer stable. Merge sort is stable only because the merge takes from the left half on ties. Stability matters when you sort records by one key after already sorting them by another (sort orders by date, then by customer, and keep the date order within each customer).

**Why split with `fast.next && fast.next.next`?** For a two-node list, this stops `slow` at the first node, so the halves are 1 and 1. The other common form (`fast && fast.next`) stops `slow` at the second node, so the halves are 2 and 0, and the recursion never shrinks: infinite recursion on any list of two nodes.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function mergeTwoLists(a: ListNode | null, b: ListNode | null): ListNode | null {
  const dummy = new ListNode();
  let tail = dummy;
  while (a && b) {
    if (a.val <= b.val) { tail.next = a; a = a.next; }   // `<=` keeps it stable
    else                { tail.next = b; b = b.next; }
    tail = tail.next;
  }
  tail.next = a ?? b;            // the leftover is already sorted
  return dummy.next;
}

export function sortList(head: ListNode | null): ListNode | null {
  if (!head || !head.next) return head;
  let slow = head, fast = head;
  while (fast.next && fast.next.next) { slow = slow.next!; fast = fast.next.next; }
  const right = slow.next;
  slow.next = null;              // cut
  return mergeTwoLists(sortList(head), sortList(right));
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `mergeTwoLists` (iterative) | O(n + m) | O(1) |
| `mergeTwoLists` (recursive) | O(n + m) | O(n + m) call stack |
| `sortList` (top-down) | O(n log n) | O(log n) call stack |
| `sortList` (bottom-up) | O(n log n) | O(1) |

## Common mistakes

1. **No dummy node.** Picking the head with special cases, then getting the case where one list is empty wrong.
2. **Forgetting to advance `tail`.** Every new node overwrites `tail.next`, and the result has one node.
3. **Looping one node at a time over the leftover list** instead of `tail.next = a ?? b`. Correct but slower to write, and it's easy to forget one of the two lists.
4. **Using `<` and losing stability.** Invisible in value-only tests. The node-identity test catches it.
5. **Recursive merge on long lists.** Stack overflow at a few thousand to tens of thousands of nodes.
6. **Wrong midpoint in merge sort.** `fast && fast.next` with `fast = head` gives halves of 2 and 0 for a two-node list, and the recursion never ends.
7. **Not cutting the list (`slow.next = null`)** before recursing. The left half still contains the right half, and the sort loops or duplicates nodes.
8. **Sorting values instead of nodes** in L3. If nodes carry other data (a real record), swapping values only would separate the key from its record.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| interleaving lists | The standard example. |
| empty inputs | Both empty, one empty (mistake 1). |
| one list entirely before the other | The leftover is attached correctly (mistake 3), negatives. |
| 400 random cases vs concatenate-and-sort | Brute-force reference with duplicates and negatives. |
| reuses every input node exactly once | No copying, no lost or duplicated nodes. |
| equal values: nodes from `a` first | Stability by node identity (mistake 4). |
| all-equal values | Stability when every comparison is a tie. |
| 200,000 + 200,000 nodes | Rules out recursion (mistake 5) and quadratic work. |
| sorts small lists | Basic L3 behaviour. |
| empty, one, sorted, reversed, all equal | Edge cases, including the two-node split (mistake 6). |
| stable and reuses nodes | Compares node order against `Array.prototype.sort` (which is stable) on random lists with many ties (mistake 8). |
| random lists with large values | Values up to 2e9 and negatives. |
| 200,000 random nodes | O(n log n); insertion sort would take far too long. |

## How to test

```bash
cd practice/dsa
npm test -- 042
npx vitest 042                  # watch mode
npx vitest run 042 -t "L2"      # one level
npm run test:solution -- 042
```

## Follow-up questions to expect

- **"Merge k sorted lists."** That's question 049. Merging them one by one is O(k · N). Use a min-heap of the k front nodes (O(N log k)), or merge in pairs like a tournament (also O(N log k)).
- **"Sort the list in O(1) extra space."** Bottom-up merge sort: walk the list merging runs of size 1, then 2, then 4, and so on, cutting and reattaching sublists with a few pointers. No recursion at all. It's longer to write, so offer it and ask if they want it coded.
- **"The two inputs are files of 100 GB each, on disk."** Same algorithm, streaming: read a buffer from each file, merge into an output buffer, flush when full. That's the merge phase of external merge sort, which databases use for `ORDER BY` on large tables and LSM trees use during compaction.
- **"What if the lists are sorted in different directions?"** Reverse one of them first (question 041), O(n), then merge. Or merge from the back if they're doubly linked.
- **"Remove duplicates while merging."** Before appending a node, skip it if its value equals `tail.val` (and `tail` isn't the dummy). Same O(n + m).
