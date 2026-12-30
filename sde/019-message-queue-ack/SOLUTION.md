# 019 · Message queue with ack and visibility timeout: Solution and analysis

## Why interviewers ask this

- **Background jobs run on queues.** Sending emails, generating invoices, resizing images, settling payments: the web request puts a message on a queue and a worker does the work later. SQS, RabbitMQ, Google Cloud Tasks, BullMQ and Sidekiq are all built on the same idea.
- **The visibility timeout is the clever part.** It's how a queue gets **at-least-once delivery** without knowing whether a worker is alive. Understanding it explains why your consumers must be **idempotent** (safe to run twice).
- **It tests state modelling.** Each message moves between visible, in flight, delayed, deleted and dead-lettered. Modelling these states cleanly, and getting the clock boundaries right, is the skill being tested.

**At SDE-2 level, they expect you to:** implement receive, ack and redelivery correctly, explain why duplicates happen and how to handle them, and design DLQs and FIFO groups the way SQS does.

## The key idea

A message is never handed to a worker and forgotten. It's **leased**:

```
enqueue ─► VISIBLE ──receive──► IN FLIGHT (hidden until visibleAt)
              ▲                    │   │
              │   timeout passes   │   └──ack──► deleted
              └────────────────────┘
                                   └──(received maxReceives times)──► dead-letter queue
```

Store one number per message, `visibleAt`, and decide everything from it and the clock:

- `visibleAt <= now`: visible.
- `visibleAt > now` and it has a receipt: in flight.
- `visibleAt > now` and no receipt yet: delayed.

No timers are needed. When a worker crashes, nothing happens until the next `receive` notices that `visibleAt` has passed. That's **lazy evaluation**, like lazy expiry in question 001.

Each receive issues a **new receipt handle**. This protects against a slow worker: worker 1 receives the message, takes too long, the message is redelivered to worker 2, and then worker 1 finishes. If worker 1 could still ack, it would delete a message that worker 2 is in the middle of. With a fresh handle per receive, worker 1's ack is rejected.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Enqueue, receive, ack | A `Map` keeps insertion (FIFO) order. A second map goes from receipt handle to message id. |
| L2 | Visibility timeout, redelivery, `nack`, stats | One `visibleAt` per message and an injected clock. A new receipt per receive makes old ones stale. |
| L3 | DLQ, delayed messages, FIFO groups | Check `receiveCount` when the message is about to be delivered. Delay = set `visibleAt` in the future. Groups: a hidden message blocks the rest of its group during the scan. |

### FIFO groups with one rule

The scan goes through messages in order. For a grouped message:

- If the group is already blocked, skip it.
- If the message isn't visible (in flight or delayed), **block the group** and skip it.
- If it's visible, take it, then block the group.

That one rule gives both guarantees: order within a group, and at most one in flight per group. Different groups don't block each other, so the queue still processes many groups in parallel. This is exactly how SQS FIFO's `MessageGroupId` works: in practice the group is usually a user ID, an order ID or an account ID.

### Why move to the DLQ on the *next* receive?

A message that has been received `maxReceives` times without an ack is probably a **poison message**: something about it makes the worker crash or fail every time. Retrying for ever wastes capacity and, in a FIFO group, blocks every message behind it. SQS moves it when the receive count would exceed `maxReceiveCount`, which is what this solution does.

## Solution

See [`solution/index.ts`](./solution/index.ts). The heart of `receive`:

```ts
for (const m of [...this.messages.values()]) {
  if (out.length >= maxMessages) break;
  const visible = m.visibleAt <= t;
  if (m.groupId !== undefined) {
    if (blockedGroups.has(m.groupId)) continue;
    if (!visible) { blockedGroups.add(m.groupId); continue; }
  } else if (!visible) continue;

  if (this.maxReceives !== undefined && m.receiveCount >= this.maxReceives) {
    this.moveToDeadLetter(m);
    continue;
  }

  if (m.groupId !== undefined) blockedGroups.add(m.groupId);
  if (m.receipt) this.receipts.delete(m.receipt);        // the old handle is now stale
  const receipt = `r${this.nextReceipt++}`;
  m.receipt = receipt;
  m.receiveCount++;
  m.visibleAt = t + timeout;
  this.receipts.set(receipt, m.id);
  out.push({ id: m.id, body: m.body, receiptHandle: receipt, receiveCount: m.receiveCount, groupId: m.groupId });
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `enqueue` | O(1) | |
| `receive` | O(n) | Scans messages in order. Fine for an interview. |
| `ack`, `nack` | O(1) | Through the receipt map. |
| `stats` | O(n) | |
| Space | O(n) | |

To make `receive` fast with millions of messages, keep a queue of visible messages plus a **min-heap of in-flight and delayed messages keyed by `visibleAt`**. On each receive, pop from the heap everything whose `visibleAt <= now` and put it back in the visible queue. Then receive is O(k log n) for k messages. For FIFO groups, keep one queue per group and a queue of "ready" groups.

## Common mistakes

1. **Deleting the message on receive.** If the worker crashes, the message is lost: that's at-most-once delivery.
2. **Reusing the receipt handle across deliveries.** A slow worker can then delete a message another worker is processing.
3. **Off-by-one on the visibility boundary.** Be consistent: here a message is visible when `visibleAt <= now`.
4. **Putting redelivered messages at the back of the queue.** Ordering gets worse with every failure, and FIFO groups break.
5. **Retrying poison messages for ever.** One bad message eats worker capacity indefinitely. Use a DLQ and alert on it.
6. **Thinking a FIFO queue means exactly-once processing.** A worker can finish the work and crash before acking, so the message is processed twice. Consumers must be idempotent.
7. **Using `setTimeout` per message** to make it visible again. Thousands of timers, hard to test, and lost on restart anyway.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| FIFO order, batch sizes | Basic receive. |
| received message is hidden | Two consumers don't get the same message at once. |
| ack once | Deletion, and repeated or unknown handles return `false`. |
| empty queue, invalid batch size | Edge cases. |
| redelivery at exactly the timeout | The boundary (mistake 3) and `receiveCount`. |
| stale receipt handle | Mistake 2. |
| redelivered message keeps its place | Mistake 4. |
| per-receive timeout | Option override. |
| `nack` and stats | Early return to the queue, and the three states. |
| DLQ after `maxReceives` | Poison messages move, and the next message is still delivered (mistake 5). |
| DLQ options validation | Both options together. |
| delayed messages | Hidden until the delay passes, counted as delayed. |
| one in flight per group | FIFO groups don't block other groups or ungrouped messages. |
| timed-out group message comes first | Group order survives redelivery. |

## How to test

```bash
cd practice/sde
npm test -- 019
npx vitest 019                  # watch mode
npx vitest run 019 -t "L2"      # one level
npm run test:solution -- 019
```

## Follow-up questions to expect

- **"How do you choose the visibility timeout?"** Longer than the slowest normal processing time, often 6 times the average for safety. Too short means duplicate processing; too long means slow recovery after a crash. For long jobs, the worker extends the lease while it works (`ChangeMessageVisibility` in SQS, a heartbeat).
- **"How do you make consumers idempotent?"** Store a processed-message key (the message id or a business key like the order id) in the database in the same transaction as the work, with a unique constraint. A duplicate hits the constraint and is skipped. Question 011 covers this.
- **"How do you make this durable?"** Write messages to disk or a replicated log before acknowledging the enqueue. Kafka uses a replicated append-only log; SQS replicates across availability zones. In a database-backed queue (Postgres), `SELECT ... FOR UPDATE SKIP LOCKED` is the standard way for many workers to receive without blocking each other.
- **"SQS vs Kafka?"** SQS is a work queue: messages are deleted after processing and consumers compete. Kafka is a log: messages stay for a retention period, each consumer group tracks its own offset, and you can replay. Kafka keeps order per partition; SQS FIFO keeps order per message group.
- **"What should happen to messages in the DLQ?"** Alert when the DLQ isn't empty. Inspect the messages, fix the bug, then **redrive** them back to the main queue. Don't auto-retry from the DLQ without a fix, or you're back to the poison-message loop.
