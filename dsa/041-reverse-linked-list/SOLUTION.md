# 041 · Reverse Linked List: Solution and analysis

## Why interviewers ask this

- **It's the "hello world" of pointer manipulation.** In five lines you have to hold three references (`prev`, `cur`, `next`) and update them in the right order. If you update them in the wrong order, you lose the rest of the list. Interviewers use it to see whether you can reason about mutation step by step instead of guessing.
- **It's a building block.** Reorder List (043), Reverse Nodes in K-Group (050), palindrome checks and "add two numbers stored forwards" (046) all reverse part of a list. A candidate who can write this without thinking has spare attention for the hard part of those problems.
- **The follow-ups test depth.** "Now do it recursively. What's the space cost? Now reverse only positions 2 to 4. Now check if it's a palindrome without extra memory, and don't leave the list broken." Each step adds one idea.
- **In real systems,** linked lists show up in allocators' free lists, the Linux kernel's `list_head`, LRU caches (question 001 in the SDE track) and undo stacks. Reversal itself is rarer in production than in interviews; it's asked because it's a compact test of careful mutation.

**At SDE-2 level, they expect you to:** write the iterative version in under 5 minutes with no bugs, explain why the recursive version uses O(n) stack, do `reverseBetween` with a dummy node, and do the palindrome check in O(1) space, restoring the list without being reminded.

## The key idea

Walk the list once. At each node, remember where you were going (`next`), point the node backwards (`cur.next = prev`), then step forward.

```
 prev   cur
 null    1 → 2 → 3 → null

 save next = 2, point 1 back at null, move both pointers:
 null ← 1    2 → 3 → null
       prev cur

 ... after three steps:
 null ← 1 ← 2 ← 3     cur = null, prev = 3  → return prev
```

The order inside the loop is everything: **save, flip, advance**.

```
next = cur.next   // save, or the rest of the list is lost
cur.next = prev   // flip
prev = cur        // advance
cur = next
```

**`reverseBetween`** uses a dummy node in front of the head (so `left = 1` isn't a special case) and the "head insertion" trick: keep `before` (the node before the range) and `first` (the first node of the range, which ends up last). Repeatedly take the node after `first` and move it to just after `before`.

```
 before=d  first=2
 d → 1 → 2 → 3 → 4 → 5      left=2, right=4
 move 3 to the front:  d → 1 → 3 → 2 → 4 → 5
 move 4 to the front:  d → 1 → 4 → 3 → 2 → 5   done (right - left = 2 moves)
```

**`isPalindrome`** finds the middle with slow and fast pointers, reverses the second half, compares the two halves node by node, and then **reverses the second half back** and reattaches it.

## How to recognise this pattern

- The statement says "in place", "O(1) extra space" or "without modifying the values" about a linked list.
- You need to read a list **backwards** (from the tail), but you only have `next` pointers.
- Words like "reverse", "reorder", "rotate", "palindrome", or "digits stored in forward order".

Other problems that use it: **Reorder List** (143, question 043), **Reverse Nodes in K-Group** (25, question 050), **Palindrome Linked List** (234), **Add Two Numbers II** (445, question 046 L2), **Swap Nodes in Pairs** (24).

## Approaches

**1. Copy into an array.** Read the values into an array, then write them back in reverse (or build new nodes). O(n) time, O(n) space. It fails the "relink the nodes" rule, and it misses the point of the question. Mention it only as a baseline.

**2. Recursion.** Reverse the rest of the list, then hook the current node onto the end.

```ts
function rev(head) {
  if (!head || !head.next) return head;
  const newHead = rev(head.next);
  head.next.next = head;   // the node after me now points back at me
  head.next = null;
  return newHead;
}
```

O(n) time but O(n) stack. With 300,000 nodes it throws "Maximum call stack size exceeded" in Node. Elegant, and good to know, because interviewers often ask for it as a follow-up.

**3. Iterative three pointers (optimal).** O(n) time, O(1) extra space. Shown above.

**How to talk through it:** "The easy way is to copy into an array, but that's O(n) space and doesn't relink anything. Recursion is neat, but the call stack is O(n), which breaks on long lists. So I'll walk once with `prev`, `cur` and `next`. Let me trace it on three nodes before I code it." Tracing on a small list out loud is what interviewers want to see.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Reverse the whole list, reuse nodes | Three pointers: save, flip, advance. |
| L2 | No recursion; `reverseBetween` in one pass | A dummy node removes the `left = 1` special case. Head insertion reverses the range while walking it once. |
| L3 | Palindrome in O(1) space, list unchanged | Slow/fast pointers find the middle, reverse the second half, compare, reverse back. |

**Why a dummy node?** When `left = 1`, the head of the list changes. Without a dummy you need an `if` for that case, and it's the case people get wrong. With `dummy.next = head`, every range has a node before it, and you return `dummy.next`.

**Why head insertion instead of "reverse the segment and reconnect"?** Both work. Reverse-and-reconnect needs four saved pointers (node before, first, last, node after). Head insertion needs two (`before`, `first`) and naturally stops at the end of the list when `right` is too large. Fewer pointers means fewer bugs under pressure.

**Why restore the list in L3?** A function called `isPalindrome` that silently breaks its input is a bug, even if it returns the right answer. Callers don't expect a read-only-sounding function to mutate. Restoring costs one more O(n/2) pass and no extra memory. In a multi-threaded language you'd also mention that the list is temporarily broken during the check, so other readers must not see it.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function reverseList(head: ListNode | null): ListNode | null {
  let prev: ListNode | null = null;
  let cur = head;
  while (cur) {
    const next: ListNode | null = cur.next;
    cur.next = prev;
    prev = cur;
    cur = next;
  }
  return prev;
}

export function reverseBetween(head, left, right) {
  // ...validate left/right (RangeError)...
  const dummy = new ListNode(0, head);
  let before: ListNode = dummy;
  for (let i = 1; i < left; i++) {
    if (!before.next) return head;           // left is past the end
    before = before.next;
  }
  const first = before.next;
  if (!first) return head;
  for (let i = left; i < right && first.next; i++) {
    const moved = first.next;                // take the node after `first`...
    first.next = moved.next;
    moved.next = before.next;                // ...and put it at the front of the range
    before.next = moved;
  }
  return dummy.next;
}

export function isPalindrome(head: ListNode | null): boolean {
  if (!head || !head.next) return true;
  let slow = head, fast = head;
  while (fast.next && fast.next.next) { slow = slow.next!; fast = fast.next.next; }
  const secondHead = reverseList(slow.next);
  let a: ListNode | null = head, b = secondHead, ok = true;
  while (b) {
    if (a!.val !== b.val) { ok = false; break; }
    a = a!.next; b = b.next;
  }
  slow.next = reverseList(secondHead);       // put the list back
  return ok;
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `reverseList` (iterative) | O(n) | O(1) |
| `reverseList` (recursive) | O(n) | O(n) call stack |
| `reverseBetween` | O(right): one pass up to the end of the range | O(1) |
| `isPalindrome` | O(n): about 2.5 passes in total | O(1) |

## Common mistakes

1. **Flipping before saving.** `cur.next = prev` first, then `next = cur.next`, makes `next` equal `prev`, and the loop goes backwards forever or stops after one node.
2. **Returning `cur` instead of `prev`.** When the loop ends, `cur` is `null`. The new head is `prev`.
3. **Forgetting that the old head must end with `null`.** With the iterative version this happens naturally (the first flip sets it to `null`). In the recursive version, forgetting `head.next = null` creates a two-node cycle.
4. **Recursing on long lists.** It passes small tests and fails at a few thousand to tens of thousands of nodes, depending on the runtime.
5. **Special-casing `left = 1` in `reverseBetween`** instead of using a dummy node, and returning the old head when the head changed.
6. **Off-by-one in positions.** Positions are 1-indexed. Walking `left` steps instead of `left - 1` puts `before` inside the range.
7. **Not restoring the list in `isPalindrome`.** The answer is right, but the caller's list is now cut in half. The tests check this.
8. **Wrong middle for even lengths.** If `slow` stops one node too late, the first half is longer than the second and the comparison is off by one. Use `fast.next && fast.next.next` so `slow` ends at the left middle.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| reverses a normal list | The basic behaviour. |
| empty, one and two nodes | Null handling and the smallest real case (mistakes 2, 3). |
| reuses the same node objects | Rules out copying values or building new nodes; checks the old head now ends the list. |
| 300 random lists vs array reference | Brute-force reference with duplicates, negatives and values near 1e9. |
| 300,000 nodes quickly | Rules out recursion (mistake 4) and anything slower than linear. |
| `reverseBetween` examples | Middle range, whole list, single position, `right` past the end. |
| `reverseBetween` edge cases | Empty list, `left` past the end, and `RangeError` for bad ranges (mistake 6). |
| `reverseBetween` 400 random cases | Matches an array slice-and-reverse reference and reuses nodes (mistake 5). |
| `reverseBetween` on 300,000 nodes | One linear pass. |
| odd and even palindromes | Both middle cases (mistake 8). |
| empty, single, all-equal | Trivial palindromes. |
| list unchanged afterwards | Same nodes, same order (mistake 7). |
| 400 random lists, half palindromes | Random inputs where many answers are `true`, so a function that always says `false` can't pass. |
| 300,001-node palindrome | Linear time and still restored. |

## How to test

```bash
cd practice/dsa
npm test -- 041
npx vitest 041                  # watch mode
npx vitest run 041 -t "L2"      # one level
npm run test:solution -- 041
```

## Follow-up questions to expect

- **"Write it recursively. What does it cost?"** Shown in Approaches. O(n) time, O(n) stack. Say that it can overflow on long lists, and that JavaScript engines don't reliably do tail-call optimisation (and this recursion isn't a tail call anyway, because work happens after the call returns).
- **"Reverse a doubly linked list."** Walk the list and swap `prev` and `next` on every node. The new head is the last node you visited. Same O(n) time, O(1) space.
- **"Is the palindrome check safe if another thread reads the list at the same time?"** No. For a moment the list is split in two. Either hold a lock for the whole check, or use the O(n)-space version (copy values to an array) which never mutates. That trade-off, speed and memory against safety, is the answer they want.
- **"Reverse in groups of k."** That's question 050. Reuse `reverseBetween`-style logic for each group, with a look-ahead to leave a short last group alone.
- **"Why would you ever use a linked list in JavaScript, where arrays are fast?"** Mostly you wouldn't: arrays are contiguous and cache-friendly. Linked lists win when you need O(1) insert and delete at a known node without shifting elements, such as LRU caches, or when nodes are already embedded in other objects (intrusive lists in kernels and game engines).
