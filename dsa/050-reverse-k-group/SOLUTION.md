# 050 · Reverse Nodes in K-Group: Solution and analysis

## Why interviewers ask this

- **It's the hardest common linked-list question, and almost all of the difficulty is bookkeeping.** Reversing a list is easy. Reversing a *part* of a list and stitching it back to what comes before and after, repeatedly, is where people lose pointers. It's a good test of whether you can keep four or five references straight under pressure.
- **It shows how you structure code.** Strong candidates separate "is there a full group ahead?", "reverse this group" and "reconnect", and use a dummy node so the first group isn't a special case. Weak candidates write one tangled loop.
- **The same pointer surgery appears in real code**: kernel and allocator free lists, LRU lists that move blocks of entries, and packet or buffer chains that get reordered in network stacks. More often, though, it's asked because it's a compact test of careful coding.

**At SDE-2 level, they expect you to:** write a working iterative solution in about 25 minutes, explain the role of each pointer, handle the short last group, and adapt it to the "from the end" variant without starting over.

## The key idea

Use a **dummy** node in front of the head, and a pointer `groupPrev` to the node just before the current group.

```
 dummy → 1 → 2 → 3 → 4 → 5        k = 2
 ^gp     ^first  ^kth
                    groupNext = 3

 reverse 1 → 2 onto groupNext:   2 → 1 → 3 ...
 then  gp.next = kth (2),  gp = first (1)

 dummy → 2 → 1 → 3 → 4 → 5
             ^gp
```

For each group:

1. Walk `k` steps from `groupPrev` to find `kth`, the last node of the group. If you hit `null` first, stop: the rest is a short group.
2. Remember `groupNext = kth.next`.
3. Reverse the nodes from `first = groupPrev.next` up to `kth`. The trick: start the reversal with `prev = groupNext` instead of `null`. Then the old first node, which becomes the group's last node, already points to the rest of the list.
4. Reconnect the front: `groupPrev.next = kth`. Move on: `groupPrev = first`.

**L3** is a small change: count the length `n`, skip the first `n % k` nodes, and run the same loop from there. Every remaining group is full.

## How to recognise this pattern

- "Reverse a part of a linked list" (between positions, in groups, alternate groups).
- "Rearrange the nodes in place / without changing values".
- Anything where the head might change: use a dummy node.

Other problems: **Reverse Linked List** (206, question 041), **Reverse Linked List II** (92, reverse between positions), **Swap Nodes in Pairs** (24, this problem with k = 2), **Reorder List** (143, question 043).

## Approaches

**1. Copy values into an array, reverse chunks, write values back.** O(n) time, O(n) space, and it swaps values rather than nodes. Easy to get right, but it fails L2 on both counts. Mention it as a baseline.

**2. Recursion per group.** Check there are k nodes; reverse them; set the old first node's `next` to `reverse(rest)`. Short and clear, O(n) time, but O(n / k) stack frames. With k = 2 and 200,000 nodes that's 100,000 frames, which overflows Node's stack.
```
function rev(head, k):
    if fewer than k nodes from head: return head
    newHead = reverse first k nodes
    head.next = rev(node after group, k)   // head is now the group's tail
    return newHead
```

**3. Iterative with a dummy node (optimal).** O(n) time (each node is visited twice: once to check the group, once to reverse), O(1) extra space.

**How to talk through it:** "I'll reuse the standard reversal on each group. The hard part is reconnecting, so I'll use a dummy node and a pointer to the node before the group. Before reversing I check there are k nodes, so the short tail stays untouched. Recursion would be shorter, but it costs n/k stack frames, so I'll do it iteratively."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Correct groups, short tail untouched, validate `k` | Look ahead k nodes before reversing anything. |
| L2 | Relink, O(1) space, no recursion | Iterative loop with `dummy` and `groupPrev`. Reverse onto `groupNext`. |
| L3 | Groups from the tail | One counting pass, skip `n % k` nodes, then reuse the L2 routine unchanged. |

**Why look ahead before reversing?** If you reverse as you go and then discover the group was short, you must reverse it back. That's correct but doubles the work and the bug surface. Checking first keeps the loop simple.

**Why make the reversal routine take "the node before"?** Because L3 is then a one-line change: pass a different starting node. Designing the helper this way in L1 is what makes the follow-up cheap. Interviewers notice that.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function reverseGroupsAfter(before: ListNode, k: number): void {
  let groupPrev = before;
  for (;;) {
    let kth: ListNode | null = groupPrev;
    for (let i = 0; i < k && kth; i++) kth = kth.next;
    if (!kth) return;                     // short group: leave it

    const groupNext = kth.next;
    const first = groupPrev.next!;
    let prev: ListNode | null = groupNext; // reverse ONTO the rest of the list
    let cur: ListNode | null = first;
    while (cur !== groupNext) {
      const next: ListNode | null = cur!.next;
      cur!.next = prev;
      prev = cur;
      cur = next;
    }
    groupPrev.next = kth;
    groupPrev = first;
  }
}

export function reverseKGroup(head: ListNode | null, k: number): ListNode | null {
  checkK(k);
  if (k === 1) return head;
  const dummy = new ListNode(0, head);
  reverseGroupsAfter(dummy, k);
  return dummy.next;
}

export function reverseKGroupFromEnd(head: ListNode | null, k: number): ListNode | null {
  checkK(k);
  if (k === 1) return head;
  let n = 0;
  for (let p = head; p; p = p.next) n++;
  const dummy = new ListNode(0, head);
  let before = dummy;
  for (let i = 0; i < n % k; i++) before = before.next!;
  reverseGroupsAfter(before, k);
  return dummy.next;
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `reverseKGroup` | O(n): each node is visited by the look-ahead and by the reversal | O(1) |
| `reverseKGroupFromEnd` | O(n): one extra counting pass | O(1) |
| recursive alternative | O(n) | O(n / k) call stack |

## Common mistakes

1. **Reversing the short last group.** Always check there are k nodes before touching any pointer.
2. **Losing the connection to the next group.** If the reversed group's last node points to `null`, the rest of the list disappears. Reversing onto `groupNext` avoids it.
3. **Not updating `groupPrev` to the old first node.** The next group then attaches to the wrong place, and nodes get skipped or looped.
4. **Special-casing the first group** instead of using a dummy node. More code, more bugs, and the returned head is easy to get wrong.
5. **Swapping values instead of nodes.** Fails the "nodes, not values" test, and in real code values may be large objects or the nodes may be referenced elsewhere.
6. **Recursion on long lists.** Works on LeetCode-sized inputs, overflows at 100,000 groups.
7. **L3: reversing the whole list, doing L1, and reversing back.** That gives the wrong answer: the groups come out mirrored. Skip `n % k` nodes instead.
8. **Not validating `k`.** `k = 0` makes the look-ahead never advance, so the loop never ends.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| k = 2 and k = 3 on [1..5] | The standard examples, with a short last group (mistake 1). |
| k = 1, k = length, k > length | Boundaries of group size. |
| empty, single node | Null handling. |
| k = 0, -2, 1.5 | Input validation (mistake 8). Must be `RangeError`. |
| 400 random cases vs array reference | Brute-force reference, including duplicate and negative values. |
| nodes, not values | Checks node identity in the result (mistake 5). |
| 200,000 nodes, k = 2 | Rules out recursion (mistake 6) and anything slower than linear. |
| 200,123 nodes, k = 1000 | Large groups and a short tail. |
| every node exactly once | Catches lost or duplicated nodes (mistakes 2, 3). |
| from-end examples | The short group moves to the front (mistake 7). |
| multiple of k | From-end equals from-head when nothing is left over. |
| random from-end vs reference, node reuse | Correctness and relinking for L3. |
| 200,001 nodes from the end | Linear time for L3. |

## How to test

```bash
cd practice/dsa
npm test -- 050
npx vitest 050                  # watch mode
npx vitest run 050 -t "L2"      # one level
npm run test:solution -- 050
```

## Follow-up questions to expect

- **"Reverse the short last group too."** Remove the look-ahead check: reverse up to k nodes, stopping at `null`. Then the last group is reversed whatever its size.
- **"Reverse every other group"** (reverse k, skip k, reverse k...). Same loop, but after each reversed group, advance `groupPrev` k more nodes without reversing.
- **"Do it on a doubly linked list."** Each reversal also swaps `prev` and `next` on every node, and you must fix the `prev` of `groupNext` and of the new first node. Same structure, twice the pointer updates.
- **"How would you test this code?"** Compare against a simple array-based reference on many random inputs (as these tests do), plus targeted edge cases: k = 1, k = n, k > n, n divisible by k, empty. Also check node identity, because a value-swapping bug can pass value-only tests.
- **"Why is the iterative version still O(n) when it looks ahead k nodes for every group?"** Each node is visited once by a look-ahead and once by a reversal. The final failed look-ahead touches fewer than k nodes. So the total is at most about 2n steps.
