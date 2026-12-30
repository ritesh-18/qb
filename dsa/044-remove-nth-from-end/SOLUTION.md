# 044 · Remove Nth Node From End: Solution and analysis

## Why interviewers ask this

- **It tests the "gap" two-pointer trick.** If one pointer starts `n` nodes ahead of the other and both move at the same speed, then when the front pointer reaches the end, the back pointer is `n` nodes from the end. It's a small idea that interviewers expect you to know, because it shows up in many list and stream problems.
- **It's a dummy-node test.** Removing the head (`n = length`) is the case most people get wrong. A dummy node in front of the head turns it into a normal case.
- **It checks input validation.** What if `n` is bigger than the list? A good answer detects that during the first phase and throws before modifying anything.
- **The one-pass idea is practical.** "Show me the last 100 lines of this file" (`tail -n 100`) and "the k-th most recent event in a stream" are the same problem, solved with a fixed-size buffer. That's what L2 turns this into.

**At SDE-2 level, they expect you to:** state the two-pass solution, then write the one-pass version with a dummy node, explain why it's still O(n), handle the head case and invalid `n`, and generalise to a stream with a ring buffer.

## The key idea

Put a dummy node before the head. Move `fast` forward `n` nodes. Then move `fast` and `slow` together until `fast` is on the last node. Now `slow` is the node **just before** the one to remove.

```
 n = 2
 d → 1 → 2 → 3 → 4 → 5
 s       f                 fast is 2 nodes ahead
 d → 1 → 2 → 3 → 4 → 5
             s       f     fast is on the last node
 slow.next = slow.next.next   →   d → 1 → 2 → 3 → 5
```

Stopping at "the node before" is why you start both pointers at the dummy and stop when `fast.next` is `null` rather than when `fast` is `null`.

**L2 (streams):** you can't move a second pointer through a stream that's already gone, so keep the last `k` items in a **ring buffer** (a fixed-size array where the write position wraps around). After the stream ends, the oldest item in the buffer is exactly `k` from the end.

```
 k = 3, stream 1 2 3 4 5
 ring after each item: [1,_,_] [1,2,_] [1,2,3] [4,2,3] [4,5,3]
 count = 5, oldest slot = 5 % 3 = 2 → ring[2] = 3   (3rd from the end)
```

**L3 (swap)** finds the two positions `k` and `length - k + 1`, walks to the node before each one, and relinks. The adjacent case needs its own three-line branch, because there the second node's "previous" is the first node itself.

## How to recognise this pattern

- "k-th from the end", "last k", "middle", "n-th from the back" of a list or stream.
- "One pass" or "you can't store the whole input".
- A fixed distance between two positions that you want to maintain while scanning.

Other problems that use it: **Middle of the Linked List** (876, fast and slow), **Rotate List** (61, find the k-th from the end and cut there), **Swapping Nodes in a Linked List** (1721, L3 here), **Delete the Middle Node** (2095), and the Unix `tail` command (ring buffer).

## Approaches

**1. Two passes.** Count the length `L`, then walk `L - n` nodes from the dummy and unlink. O(n) time, O(1) space. Perfectly good, and you should say it first.

**2. Array of nodes.** Store references, then unlink `nodes[L - n]` using `nodes[L - n - 1]`. One pass, O(n) space.

**3. Two pointers with a gap (optimal for lists).** One pass, O(1) space.

```
fast = slow = dummy
repeat n times: if fast.next is null → RangeError; fast = fast.next
while fast.next: fast = fast.next; slow = slow.next
slow.next = slow.next.next
```

**4. Ring buffer (optimal for read-once streams).** One pass, O(k) space.

**How to talk through it:** "Counting the length first is two passes, which is fine and also O(n). If they want one pass, I keep two pointers `n` apart. I'll start both at a dummy node so removing the head isn't special. While moving `fast` ahead, if I fall off the list, `n` is too large, and I can throw before I've changed anything."

Be honest about one point: one pass with two pointers touches about the same number of nodes as two passes (about 2n pointer moves in both). The real gain is for streams, where a second pass is impossible. Saying that shows you understand the trade-off and aren't just reciting the trick.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Remove, head case, validation | Dummy node; gap of `n`; throw during the first phase so nothing is mutated. |
| L2 | Read-once stream, O(k) memory | Ring buffer of size `k`; the oldest slot (`count % k`) is the answer. Validate `k` before reading. |
| L3 | Swap two nodes by relinking | Walk to both "previous" nodes from a dummy; separate branch for adjacent nodes; order the positions so `i < j`. |

**Why validate before mutating?** A function that throws halfway through leaves the caller's data in a half-changed state. Here it's easy to avoid: the first phase (moving `fast`) discovers whether `n` is valid, and no pointer has changed yet. Databases call this property "atomic": the operation either fully happens or doesn't happen at all.

**Why a ring buffer and not a queue with `shift()`?** `Array.prototype.shift` moves every element, so it's O(k) per item. A ring buffer writes to `count % k`, O(1) per item, with no allocation after the start.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function removeNthFromEnd(head: ListNode | null, n: number): ListNode | null {
  checkPositiveInt(n, 'n');
  const dummy = new ListNode(0, head);
  let fast: ListNode = dummy;
  for (let i = 0; i < n; i++) {
    if (!fast.next) throw new RangeError(`n = ${n} is larger than the list`);
    fast = fast.next;
  }
  let slow: ListNode = dummy;
  while (fast.next) { fast = fast.next; slow = slow.next!; }
  slow.next = slow.next!.next;
  return dummy.next;
}

export function kthFromEnd<T>(source: Iterable<T>, k: number): T {
  checkPositiveInt(k, 'k');
  const ring: T[] = new Array(k);
  let count = 0;
  for (const item of source) { ring[count % k] = item; count++; }
  if (count < k) throw new RangeError(`k = ${k} but the sequence has only ${count} items`);
  return ring[count % k] as T;            // the oldest slot
}

// swapNodes: positions i < j, prevX before x, prevY before y
if (x.next === y) {                       // adjacent
  x.next = y.next; y.next = x; prevX.next = y;
} else {
  const afterX = x.next;
  x.next = y.next; y.next = afterX;
  prevX.next = y;  prevY.next = x;
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `removeNthFromEnd` (two passes) | O(L) | O(1) |
| `removeNthFromEnd` (gap pointers) | O(L), one pass | O(1) |
| `kthFromEnd` | O(L), one pass | O(k) |
| `swapNodes` | O(L): one count, then walks to the two positions | O(1) |

## Common mistakes

1. **No dummy node.** Removing the head (`n = length`) then needs a special case, and many solutions crash or return the old head.
2. **Stopping one node too late.** If you loop `while (fast)` instead of `while (fast.next)`, `slow` lands *on* the node to delete, and in a singly linked list you can't unlink a node without its predecessor.
3. **Moving `fast` n - 1 or n + 1 steps.** Off-by-one. Trace `[1, 2]` with `n = 2` and `n = 1` before coding.
4. **Not checking `n > length`.** `fast.next` becomes `null` and the code crashes with a `TypeError` instead of a clear `RangeError`.
5. **Mutating before validating**, so a bad `n` leaves the list damaged.
6. **Reading the stream twice** in L2, or copying it into an array (O(L) memory). The one-shot test catches the first; the second passes the tests but fails the memory requirement, and an interviewer will ask about it.
7. **Using `shift()` for the buffer.** Correct, but O(k) per item.
8. **L3: swapping values** instead of nodes, or forgetting the adjacent case, which creates a cycle (`y.next = x` and `x.next = y`).
9. **L3: assuming the k-th from the start comes first.** When `k > length / 2` it's the other way round. Order the two positions before relinking.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| middle, end and front | The three positions, including the head (mistake 1). |
| removing the only node | Result is `null`; two-node edge cases (mistake 3). |
| RangeError, list unchanged | Validation and atomicity (mistakes 4, 5). |
| 400 random cases, node identity | Brute-force `splice` reference; no other node is lost or copied. |
| k-th from the end of arrays and strings | Basic L2, works on any iterable. |
| one-shot generator, read once fully | Enforces one pass (mistake 6). |
| RangeError for bad `k` or short stream | Validation for L2. |
| 2,000,000-item stream | Linear time, O(1) per item (mistake 7). |
| 300,000-node list, three removals | Linear time for L1, including removing the head of a long list. |
| non-adjacent swap | Basic L3, including a list with repeated values. |
| head/tail, adjacent, middle, single | Every special shape (mistakes 8, 9). |
| RangeError for bad `k` | Validation for L3. |
| 400 random swaps, node identity | Brute-force array swap reference on nodes and values. |

## How to test

```bash
cd practice/dsa
npm test -- 044
npx vitest 044                  # watch mode
npx vitest run 044 -t "L2"      # one level
npm run test:solution -- 044
```

## Follow-up questions to expect

- **"Is one pass really faster than two?"** Not by much. Both do about 2L pointer moves. One pass can be a little friendlier to the CPU cache because the two pointers are close together, but the main reason to prefer it is streams, where a second pass is impossible.
- **"Implement `tail -n 100` for a 50 GB log file."** Don't read 50 GB. Seek to the end and read backwards in blocks, counting newlines until you have 100. If the input is a pipe (can't seek), use the ring buffer from L2 with 100 slots.
- **"Remove the middle node."** Fast and slow pointers: `fast` moves two steps for each one `slow` moves. Start `fast` one step ahead (or from a dummy) so `slow` stops before the middle.
- **"Rotate the list right by k."** Find the k-th node from the end with the same gap trick (after `k %= length`), cut there, and attach the old tail to the old head.
- **"Delete a node when you're given only that node, not the head."** Copy the next node's value into it and unlink the next node. It doesn't work for the last node, and it changes node identity, so mention both limits.
