# 044 · Transactional outbox

**Topic:** distributed systems, messaging, data consistency · **Asked at:** system design and backend rounds at Razorpay, PhonePe, Swiggy, Uber, Shopify, and any company running Kafka or RabbitMQ next to a relational database

When a service saves an order **and** publishes an `OrderPlaced` message, one of the two can fail, leaving the database and the message broker disagreeing. The outbox pattern fixes this: write the event into an `outbox` table **in the same transaction** as the data, and let a separate relay publish it later. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 044                # your code
npm run test:solution -- 044   # the reference solution
```

---

## L1 · Atomic write and a simple relay

```ts
const store = new OutboxStore();
store.transaction((tx) => {
  tx.save('order-1', { status: 'placed', amount: 499 });
  tx.addEvent('order-1', 'OrderPlaced', { amount: 499 });
});

const relay = new OutboxRelay(store, async (event) => broker.send(event));
await relay.relayOnce(); // { published: 1, failed: 0 }
```

`OutboxStore` is an in-memory database with two tables (entities and outbox):

- `transaction(fn)` calls `fn(tx)` and returns what it returns. Everything written through `tx` is staged and only becomes visible when `fn` returns. If `fn` throws, **nothing** is written and the error is rethrown.
- `tx.save(id, data)` stages an entity write. `tx.get(id)` reads the staged value if there is one, else the committed one.
- `tx.addEvent(aggregateId, type, payload)` stages an outbox record and returns the `OutboxEvent`. It gets a unique string `id` and a `seq` that counts 1, 2, 3, ... **per aggregate**. A rolled-back transaction must not use up sequence numbers.
- `getEntity(id)` returns committed data or `undefined`.
- `outbox()` returns copies of all records, in creation order: the event fields plus `status` (`'pending'`, `'published'` or `'dead'`) and `attempts` (starts at 0). `pending()` returns only the pending ones.
- `markPublished(id)` sets a record's status to `published`.

`OutboxRelay(store, publish)`:

- `relayOnce()` publishes every pending record (as a plain `OutboxEvent`, without the status fields) in creation order, marks each published after `publish` resolves, and resolves to `{ published, failed }`.

## L2 · Retries, at-least-once delivery, per-aggregate order

- If `publish` rejects, the record stays `pending`. Call `store.markFailed(id, errorMessage, maxAttempts)`, which increments `attempts`, stores `lastError`, and returns the new status. The relay counts it in `failed`.
- **Ordering:** after a failure, skip the rest of **that aggregate's** pending events for this run, so `OrderShipped` is never published before `OrderPlaced`. Other aggregates continue normally.
- `new OutboxRelay(store, publish, { maxAttempts })`, default 5. When a record's `attempts` reaches `maxAttempts`, its status becomes `'dead'`. A dead record no longer blocks its aggregate. `store.deadLetters()` returns dead records.
- This gives **at-least-once** delivery. If the broker received a message but its acknowledgement was lost, the relay sees an error and sends the same event (same `id`) again.

## L3 · Inbox: effectively-once processing

`InboxConsumer(handler)` sits on the consumer side and removes duplicates using the event `id`:

- `handle(event)` resolves `true` if it ran the handler, or `false` if that id was already processed.
- An id is marked processed **only after** the handler succeeds. If the handler throws, `handle` rejects with that error and the event can be handled again later.
- If the same event arrives twice **at the same time**, the handler must still run only once: the second call waits for the first, and resolves `false` if the first succeeded.
- `hasProcessed(id)` reports whether an id was processed.

Together, at-least-once delivery plus a deduplicating consumer gives **effectively-once** processing.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
