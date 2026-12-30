# 030 · Queue Using Stacks: Solution and analysis

## Why interviewers ask this

- **It's the standard question on amortised analysis.** One `pop` can take O(n), yet the average is O(1). Explaining why, by counting how many times each element moves, is what the interviewer wants to hear.
- **It tests whether you understand the two structures, not just their APIs.** Reversing a stack once gives queue order. Reversing it twice gives back stack order, which is the mistake many people make.
- **The idea is used for real.** Functional languages (Haskell, Clojure, Scala) build their immutable queues from two lists in exactly this way, because lists only support cheap operations at the front. The same trick gives a queue with `getMin` (question 022, L3) and is used for sliding-window aggregates in stream processing.

**At SDE-2 level, they expect you to:** write the lazy two-stack queue without hints, prove the amortised O(1) bound clearly, and handle the reverse question (stack from queues) with a clear statement of which operation pays the O(n) cost.

## The key idea

Use an **inbox** for pushes and an **outbox** for pops.

- `push`: put the item on the inbox.
- `pop` / `peek`: if the outbox is empty, pour the whole inbox into it. Pouring reverses the order, so the oldest item ends up on top of the outbox. Then pop or read the top.

```
 push 1, 2, 3     inbox: [1,2,3]   outbox: []
 pop              outbox empty → pour: inbox: []  outbox: [3,2,1]  → pop 1
 push 4           inbox: [4]       outbox: [3,2]
 pop              outbox not empty → pop 2      (4 waits in the inbox)
 pop              pop 3
 pop              outbox empty → pour: outbox: [4] → pop 4
```

The rule that matters: **only pour when the outbox is empty.** Otherwise new items would be placed on top of older ones and the order would break.

**Why amortised O(1):** each item is pushed onto the inbox once, moved to the outbox once, and popped from the outbox once. That's 3 stack operations per item, no matter how the calls are mixed. So m operations cost O(m) in total.

## How to recognise this pattern

- "Implement X using only Y" questions about basic structures.
- "Amortised" or "average O(1)" in the requirements.
- Two-ended work (add at one end, remove at the other) when your tool only works at one end.

Other problems: 225 Implement Stack using Queues (L3), 155 / question 022 Min Stack (and its MinQueue), 641 Design Circular Deque, and 239 Sliding Window Maximum (the two-stack version).

## Approaches

**1. Eager: keep one stack in queue order.** On every `push`, pour everything into the other stack, push the new item, and pour back. `push` is O(n), `pop` O(1). Correct, but each push moves every element twice.

**2. Naive lazy: pour on every pop and pour back afterwards.** `pop` is O(n) every time. This is the version that times out in L2.

**3. Optimal: lazy, pour only when the outbox is empty.** Amortised O(1) for everything.

```
push(x): inbox.push(x)
pop():   if outbox empty: while inbox not empty: outbox.push(inbox.pop())
         return outbox.pop()
```

**How to talk through it:** "A stack reverses order, so two reversals give queue order. If I only pour when the outbox is empty, each element moves once, so the total work is linear in the number of operations, which is O(1) per operation on average."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | FIFO behaviour, errors | Inbox and outbox. `RangeError` on empty. `empty()` checks both stacks. |
| L2 | Amortised O(1), proven by 1M operations | Pour **only** when the outbox is empty. `size` is the sum of both lengths. |
| L3 | Stack from a queue | One queue. After each `push`, rotate the queue `size - 1` times so the newest item is at the front. `push` O(n), `pop` and `top` O(1). |

### Why can't the reverse be O(1) amortised too?

A queue doesn't reverse anything: moving all items from one queue to another keeps their order. So there's no "pour once and you're done" trick. Each time you need the newest item, you have to cycle past the older ones. You get to choose where the O(n) goes:

- **O(n) push, O(1) pop** (the reference): rotate after each push so the queue's front is always the stack's top.
- **O(1) push, O(n) pop**: on pop, move `size - 1` items to a second queue, take the last one, and swap the queues.

Choose based on the workload: if reads are more common than writes, pay on push.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export class MyQueue<T> {
  private inbox: T[] = [];
  private outbox: T[] = [];

  push(x: T): void { this.inbox.push(x); }

  private shift(): void {
    if (this.outbox.length === 0) {
      while (this.inbox.length > 0) this.outbox.push(this.inbox.pop()!);
    }
  }

  pop(): T {
    if (this.empty()) throw new RangeError('pop from empty queue');
    this.shift();
    return this.outbox.pop()!;
  }
}

export class MyStack<T> {
  private q = new SimpleQueue<T>();

  push(x: T): void {
    this.q.enqueue(x);
    for (let i = 1; i < this.q.size; i++) this.q.enqueue(this.q.dequeue());
  }
}
```

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| `MyQueue.push` | O(1) | O(n) total |
| `MyQueue.pop`, `peek` | amortised O(1), worst case O(n) for one call | |
| `MyQueue.empty`, `size` | O(1) | |
| `MyStack.push` | O(n) | O(n) total |
| `MyStack.pop`, `top`, `empty`, `size` | O(1) | |

## Common mistakes

1. **Pouring when the outbox isn't empty.** Newer items land on top of older ones, and the queue returns them in the wrong order. The interleaved test catches this.
2. **Pouring back after every pop** (approach 2). It's correct but O(n) per call.
3. **`empty()` checking only one stack.** Items may be sitting in the inbox while the outbox is empty.
4. **Using `Array.prototype.shift`** for the queue. It's not allowed here, and in many engines it's O(n) anyway.
5. **Checking `if (!value)` to detect an empty stack** instead of checking the length. A stored `0` or `null` then looks like "empty".
6. **In `MyStack`, rotating `size` times instead of `size - 1`**, which moves the new item to the back again.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| FIFO basics | The README example. |
| interleaved pushes and pops | Mistake 1: items pushed after a pour must wait their turn. |
| size and repeated peek | `peek` doesn't remove anything. |
| `RangeError` when empty | The error contract, including after the queue is emptied. |
| 5,000 random operations vs an array | A simple reference checks every step, including `size` and `empty()` (mistake 3). |
| `0` and `null` values | Mistake 5. |
| 150,000 pushes then alternating operations | Approach 2 is about 150,000² steps here. |
| 1,000,000 mixed operations | Amortised O(1) overall. |
| stack basics and interleaving | `MyStack` order (mistake 6). |
| `MyStack` errors | The error contract. |
| 3,000 random operations vs an array | Full behaviour of `MyStack`. |

## How to test

```bash
cd practice/dsa
npm test -- 030
npx vitest 030                  # watch mode
npx vitest run 030 -t "L2"      # one level
npm run test:solution -- 030
```

## Follow-up questions to expect

- **"Prove the amortised bound formally."** Use the accounting method. Charge each item 3 units when it is pushed: one for the push onto the inbox, one for its single move to the outbox, and one for its final pop. Every real stack operation is paid for by one of these units, so m calls cost at most 3m stack operations.
- **"Can you make the worst case O(1), not just the average?"** Yes, with more stacks and incremental copying (the Hood–Melville queue, or Okasaki's real-time queue): move a few items on every operation so that no single call has to move everything. It's complex, and only worth it for hard real-time systems.
- **"Is this thread-safe?"** No. Two consumers could both see an empty outbox and both pour. In Java or Go you'd lock around `pop` and `push`, or use a proper concurrent queue such as Java's `ConcurrentLinkedQueue` or Go channels. A single-producer, single-consumer ring buffer is the usual fast option.
- **"Why would anyone build a queue this way?"** In immutable (functional) data structures, the cheap operations are at the front of a list. Two lists, one reversed, give an efficient immutable queue. Also, if each stack keeps an aggregate like a running minimum, the queue gets that aggregate for free (question 022's MinQueue).
- **"In JavaScript, what should I use in production?"** For small queues, an array with `push` and `shift` is fine. For large ones, a ring buffer or an array with a head index (like the given `SimpleQueue`) avoids O(n) `shift` calls.
