# 019 · Message queue with ack and visibility timeout

**Topic:** messaging, at-least-once delivery · **Asked at:** Amazon, Flipkart, Razorpay, Swiggy, Zepto, Atlassian

Build an in-memory work queue that works like Amazon SQS. A consumer **receives** a message, does the work, then **acks** it. If the consumer crashes before acking, the message comes back after a timeout, so no work is lost. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 019                  # your code
npm run test:solution -- 019     # the reference solution
```

---

## L1 · Enqueue, receive, ack

```ts
const q = new MessageQueue<Email>();
q.enqueue({ to: 'a@x.com' });
const [msg] = q.receive();         // msg.body, msg.receiptHandle
await send(msg.body);
q.ack(msg.receiptHandle);           // done: delete it
```

- `enqueue(body, options?)` stores a message and returns its id (a string).
- `receive(maxMessages = 1)` returns up to `maxMessages` visible messages, **oldest first**, as `{ id, body, receiptHandle, receiveCount, groupId }`. A received message is **hidden** from other `receive` calls. An empty queue returns `[]`. `maxMessages` must be an integer `>= 1`, or throw a `RangeError`.
- `ack(receiptHandle)` deletes the message and returns `true`. An unknown or already-used handle returns `false`.

## L2 · Visibility timeout and redelivery

- Options: `{ now = Date.now, visibilityTimeoutMs = 30000 }`. The tests pass a fake clock.
- A received message is hidden until `receiveTime + visibilityTimeoutMs`. From that moment on (`now >= visibleAt`) it's visible again and will be **redelivered**.
- `receive(n, { visibilityTimeoutMs })` overrides the timeout for that call.
- Each receive gives a **new** receipt handle and increases `receiveCount` (1 on the first receive). Once a message is received again, older handles for it are **stale**: `ack` with them returns `false`.
- A redelivered message keeps its **original place** in the order.
- `nack(receiptHandle)` makes the message visible immediately (returns `true`), or returns `false` for an unknown handle.
- `stats()` returns `{ visible, inFlight, delayed }`.

## L3 · Dead-letter queue, delayed messages, FIFO groups

- **Dead-letter queue:** options `maxReceives` and `deadLetterQueue` (another `MessageQueue`) must be given together, and `maxReceives` must be an integer `>= 1`; otherwise throw a `RangeError`. When `receive` comes across a visible message that has **already** been received `maxReceives` times, it moves the message's body (and `groupId`) to the dead-letter queue instead of returning it, and carries on with the next message.
- **Delayed messages:** `enqueue(body, { delayMs })` keeps the message hidden until `enqueueTime + delayMs`. It counts as `delayed` in `stats()` until then.
- **FIFO groups:** `enqueue(body, { groupId })`. Messages in the same group are delivered **one at a time, in order**: while an earlier message of the group is in flight (or delayed), later messages of that group can't be received. A single `receive` returns at most one message per group. Messages without a `groupId` aren't affected.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
