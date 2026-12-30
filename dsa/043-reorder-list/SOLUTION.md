# 043 · Reorder List: Solution and analysis

## Why interviewers ask this

- **It's three easy problems glued together.** Find the middle (fast and slow pointers), reverse a list (question 041), and merge two lists by alternating (close to question 042). Interviewers want to see you **decompose** a problem into pieces you already know. Candidates who try to solve it in one clever loop usually get lost.
- **It has a tempting O(n)-space answer.** Put the nodes in an array, then link `arr[0]`, `arr[n-1]`, `arr[1]`, ... It's correct and quick to write. The follow-up is always "now without the array", which is the real question.
- **Pointer hygiene.** The last node must end with `null`, or you create a cycle. Forgetting that is the most common bug, and it only shows up when you print the list or run a test that walks it.
- **In real code** the same moves appear when you interleave two queues fairly (round-robin scheduling between two sources), or rearrange a playlist or feed so items from the start and end alternate. It's asked mostly because it tests decomposition.

**At SDE-2 level, they expect you to:** mention the array approach, then go straight to the three-step O(1)-space version, name each step, write it cleanly with helper functions, and handle odd and even lengths without special cases.

## The key idea

The result takes nodes from the front going forwards and from the back going backwards. "Going backwards" on a singly linked list means reversing it. So:

```
 1 → 2 → 3 → 4 → 5

 1. find the middle:        1 → 2 → 3      4 → 5
                                    ^slow
 2. reverse the second half: 1 → 2 → 3      5 → 4
 3. weave them:              1 → 5 → 2 → 4 → 3
```

Use `while (fast.next && fast.next.next)` so `slow` stops at the end of the first half. With an odd length the first half gets the extra node (`1 2 3` and `4 5`), which is right, because the middle value ends up last. What matters is that the first half is never shorter than the second.

**L3 (undo)** reads the reordered list by position. Positions 0, 2, 4, ... hold the first half in order. Positions 1, 3, 5, ... hold the second half, reversed. Split the list into those two chains (the same move as Odd Even Linked List), reverse the second chain, and attach it to the end of the first.

```
 1 → 5 → 2 → 4 → 3
 even positions: 1 → 2 → 3
 odd positions:  5 → 4   reverse → 4 → 5
 join:           1 → 2 → 3 → 4 → 5
```

## How to recognise this pattern

- You need elements from **both ends** of a singly linked list, or the list in reverse, in O(1) space.
- "Rearrange", "interleave", "zigzag", "fold the list in half".
- A problem that sounds hard but breaks into "middle", "reverse", "merge".

Other problems that use it: **Palindrome Linked List** (234, question 041 L3, uses middle + reverse), **Odd Even Linked List** (328, used by L3), **Maximum Twin Sum of a Linked List** (2130, middle + reverse), **Reverse Linked List** (206, question 041).

## Approaches

**1. Array of nodes.** Copy node references into an array, then relink with two indexes moving inwards. O(n) time, O(n) space. Simple, correct, and a good thing to say first.

```ts
const nodes = [...];             // every node
let i = 0, j = nodes.length - 1;
while (i < j) { nodes[i].next = nodes[j]; i++; if (i === j) break; nodes[j].next = nodes[i]; j--; }
nodes[i].next = null;
```

**2. Stack of the second half.** Push the second half onto a stack and pop while walking the first half. Still O(n) space. A step towards the idea that "backwards means reverse".

**3. Middle + reverse + weave (optimal).** O(n) time, O(1) extra space.

**4. Recursion** that returns "the matching node from the end" as the call stack unwinds. Clever, O(n) stack, overflows on long lists. Not worth writing in an interview.

**How to talk through it:** "With an array this is easy, but that's O(n) space. Without it, the problem is that I can't walk backwards. If I reverse the second half, walking it forwards gives me the back of the list. So: find the middle, reverse the second half, then weave. Three small helpers."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Correct order, small lists | Array approach is fine here. |
| L2 | Relink nodes, O(1) space, 300k nodes | Middle (slow/fast) + reverse + weave. Cut the list at the middle so the tail ends with `null`. |
| L3 | Inverse operation | Split by position parity, reverse the odd-position chain, append. |

**Why cut at the middle (`slow.next = null`)?** After weaving, the last node of the first half must end the list. If you don't cut, it still points into the (now reversed) second half, and you get a cycle. Cutting first means the weave loop never has to think about it.

**Why weave "while (second)"?** The first half is the same length as the second or one longer. So the second half always runs out first (or at the same time), and the last first-half node keeps its `next = null` from the cut.

**Thinking about inverses (L3)** is a common senior-level follow-up: "you wrote an encoder, now write the decoder". It checks that you really understand the shape of the output, not just how you produced it. Testing with a round trip (`reorder` then `unreorder` gives the original) is also how you'd test an encoder in real life.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function reorderList(head: ListNode | null): void {
  if (!head || !head.next) return;
  let slow = head, fast = head;
  while (fast.next && fast.next.next) { slow = slow.next!; fast = fast.next.next; }
  let second = reverse(slow.next);
  slow.next = null;                            // cut: first half now ends with null
  let first: ListNode | null = head;
  while (second) {
    const firstNext = first!.next, secondNext = second.next;
    first!.next = second;
    second.next = firstNext;
    first = firstNext;
    second = secondNext;
  }
}

export function unreorderList(head: ListNode | null): void {
  if (!head || !head.next) return;
  const oddHead = head.next;
  let even = head, odd = oddHead;
  while (odd.next) {                           // split by position parity
    even.next = odd.next;  even = odd.next;
    odd.next = even.next;  if (!odd.next) break;
    odd = odd.next;
  }
  odd.next = null;
  even.next = reverse(oddHead);                // second half was stored backwards
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `reorderList` (array) | O(n) | O(n) |
| `reorderList` (middle + reverse + weave) | O(n): about 2 passes | O(1) |
| `unreorderList` | O(n) | O(1) |

## Common mistakes

1. **Not cutting the list at the middle.** The result has a cycle. The "last node ends the list" test catches it.
2. **A split that makes the second half longer than the first.** For example, cutting after node 2 of a 5-node list gives halves of 2 and 3. The weave then runs out of first-half nodes while second-half nodes remain, and `first!.next` throws on `null`. The first half must have at least as many nodes as the second. (Both common midpoint loops, `fast.next && fast.next.next` and `fast && fast.next`, satisfy that when `slow` starts at `head`.)
3. **Losing `next` pointers during the weave.** Save both `first.next` and `second.next` before changing anything.
4. **Swapping values instead of relinking.** Fails the node-identity test, and in real code the nodes may hold large records or be referenced elsewhere.
5. **Returning a new head** when the problem says in place. The head never changes here, and the tests read from the original `head`.
6. **Special-casing odd and even lengths.** With the cut and `while (second)`, both work the same way. Extra branches usually mean the invariants aren't clear yet.
7. **L3: reversing the wrong chain**, or forgetting to end the odd chain with `null` before reversing it.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| odd and even lengths | The two main shapes (mistakes 2, 6). |
| empty, one, two and three nodes | Boundaries, including `null` not throwing. |
| duplicates and negatives | Values don't affect the shape. |
| 400 random lists vs array reference | Brute-force two-index reference. |
| moves nodes, not values | Node identity in the new order (mistake 4). |
| last node ends the list | No cycle left behind (mistake 1). |
| every node exactly once on random lists | No lost or duplicated nodes (mistake 3). |
| 300,001 nodes | Linear time, no recursion. |
| undo for odd and even lengths | Basic L3. |
| undo on tiny lists | Boundaries for the parity split (mistake 7). |
| random round trips, same nodes | `unreorder(reorder(x))` gives the original nodes and a `null` end. |
| undo on 300,000 nodes | Linear time for L3. |

## How to test

```bash
cd practice/dsa
npm test -- 043
npx vitest 043                  # watch mode
npx vitest run 043 -t "L2"      # one level
npm run test:solution -- 043
```

## Follow-up questions to expect

- **"Why not just use the array? Memory is cheap."** Often that's the right call in production: clearer code, same O(n) time. Say so. The O(1) version matters when the list is huge, memory is constrained (embedded systems, kernel code), or the interviewer is testing pointer skills. Showing that you'd choose deliberately is the strong answer.
- **"Do it on a doubly linked list."** Then you can walk backwards from the tail, so there's no need to reverse: take from `head` and `tail` alternately. Remember to fix the `prev` pointers too.
- **"Interleave in groups: two from the front, then two from the back."** Same three steps. Only the weave changes: move k nodes from each list per round.
- **"Is it safe if another thread is reading the list?"** No. During the operation the list is cut in two and half of it is reversed. You'd need a lock, or build the new order separately and swap it in at the end.
- **"How did you test it?"** A brute-force array reference on random inputs, node-identity checks, a cycle check on the last node, and a round-trip with the inverse. Round-trip tests are a cheap, strong check whenever you have an operation and its inverse.
