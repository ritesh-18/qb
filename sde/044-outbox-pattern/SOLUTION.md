# 044 · Transactional outbox: Solution and analysis

## Why interviewers ask this

- **It's the standard answer to the "dual write" problem.** A service writes to its database and publishes to Kafka. There's no transaction that spans both. If you write then publish, a crash in between loses the event. If you publish then write, consumers may hear about an order that was never saved. Interviewers ask this to see whether you spot the problem and know the fix.
- **It tests delivery semantics.** You need to explain why "exactly-once delivery" over a network isn't really achievable, why the outbox gives **at-least-once**, and how consumer-side deduplication turns that into **effectively-once** processing.
- **It's used widely.** Debezium's outbox event router, Shopify, Uber, and many payment systems use it. In payments, a duplicate `PaymentCaptured` event processed twice means charging a customer twice.

**At SDE-2 level, they expect you to:** explain the dual-write failure clearly, implement the atomic write and the relay, discuss ordering and poison messages, and know where deduplication belongs.

## The key idea

```
             one database transaction
          ┌───────────────────────────────┐
 request ─►  INSERT INTO orders ...         │
          │  INSERT INTO outbox (event) ... │  commit: both or neither
          └───────────────────────────────┘
                         │
        relay (polls, or reads the change log with Debezium)
                         ▼
   publish(event) ──► broker ──► consumer: "have I seen event.id?"
        │                              ├─ yes → skip
        └─ on success: mark published  └─ no  → handle, then record id
```

The database transaction makes "the order exists" and "an event will eventually be published" the same fact. The relay then retries until the broker accepts it. Retries can cause duplicates, so the consumer remembers which event ids it has handled. That memory is called the **inbox**.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Transactions with entity and outbox, a relay | Stage every write in the transaction and apply all of it only if `fn` returns. Sequence numbers are computed from staged state, so a rollback leaves no gaps. |
| L2 | Retries, dead letters, per-aggregate ordering | A failed event blocks only its own aggregate for the rest of the run. After `maxAttempts` it becomes dead and stops blocking. |
| L3 | Inbox consumer | Record the id **after** the handler succeeds. Deduplicate concurrent deliveries by sharing the in-flight promise. |

### Why block only the failed aggregate?

Consumers usually care about order **within** one entity (placed, then paid, then shipped), not across entities. Blocking the whole outbox on one failing event would stop every order in the system. Blocking nothing would let `OrderShipped` arrive before `OrderPlaced`. Per-aggregate blocking is the middle ground, and matches Kafka's model, where messages with the same key go to the same partition and stay in order.

### Why let dead events stop blocking?

A "poison" event (for example, one whose payload the broker rejects every time) would otherwise block its aggregate forever. After enough attempts, park it in a dead-letter list for a human to look at, and let the aggregate move on. This trades strict ordering for availability, and the trade-off should be said out loud in the interview. Some systems choose the opposite and keep blocking, with an alert.

### Why mark the inbox only after success?

If you record the id first and the handler then fails, the retry is treated as a duplicate and the event is lost. If you record it after, a crash between "handler done" and "record id" causes a duplicate on retry. In a real database you remove that gap by writing the handler's changes **and** the inbox row in the same transaction, which is the outbox idea used again on the consumer side.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
transaction<T>(fn: (tx: Transaction) => T): T {
  const staged = new Map<string, unknown>();
  const events: OutboxRecord[] = [];
  const seqs = new Map(this.lastSeq);       // a copy: discarded if fn throws
  let nextId = this.nextId;
  const tx: Transaction = {
    save: (id, data) => void staged.set(id, data),
    get: (id) => (staged.has(id) ? staged.get(id) : this.entities.get(id)),
    addEvent: (aggregateId, type, payload) => {
      const seq = (seqs.get(aggregateId) ?? 0) + 1;
      seqs.set(aggregateId, seq);
      const rec = { id: `evt-${nextId++}`, aggregateId, type, payload, seq, status: 'pending', attempts: 0 };
      events.push(rec);
      return toEvent(rec);
    },
  };
  const result = fn(tx);                    // throws → nothing below runs
  for (const [id, data] of staged) this.entities.set(id, data);
  this.records.push(...events);
  this.lastSeq = seqs;
  this.nextId = nextId;
  return result;
}
```

```ts
async relayOnce() {
  let published = 0, failed = 0;
  const blocked = new Set<string>();
  for (const rec of this.store.pending()) {
    if (blocked.has(rec.aggregateId)) continue;
    try {
      await this.publish(toEvent(rec));
      this.store.markPublished(rec.id);
      published++;
    } catch (err) {
      failed++;
      const status = this.store.markFailed(rec.id, errorMessage(err), this.maxAttempts);
      if (status === 'pending') blocked.add(rec.aggregateId);
    }
  }
  return { published, failed };
}
```

```ts
async handle(event: OutboxEvent): Promise<boolean> {
  if (this.processed.has(event.id)) return false;
  const running = this.inFlight.get(event.id);
  if (running) { await running.catch(() => undefined); return this.handle(event); }
  const p = (async () => { await this.handler(event); this.processed.add(event.id); })();
  this.inFlight.set(event.id, p);
  try { await p; return true; } finally { this.inFlight.delete(event.id); }
}
```

## Complexity

With p pending records:

| Operation | Time | Notes |
| --- | --- | --- |
| `transaction` | O(writes in it) | |
| `relayOnce` | O(p) publishes | `markPublished` uses a linear `find` here. A real table has an index on id. |
| `InboxConsumer.handle` | O(1) | A set lookup. |
| Space | O(all events) | Published rows should be deleted or archived by a cleanup job. The inbox set should also expire old ids. |

## Common mistakes

1. **Publishing inside the database transaction.** If the commit then fails, the event is already out. If the broker is slow, the transaction holds locks while it waits.
2. **Using `setTimeout`/"publish after commit" in application memory.** A crash after commit loses the event. The outbox row is what makes it durable.
3. **Marking the inbox before running the handler**, which turns a failure into a silently dropped event.
4. **Ignoring ordering**, for example publishing failed events at the back of a queue so that `OrderShipped` overtakes `OrderPlaced`.
5. **Infinite retries on a poison message** with no dead-letter path or alert.
6. **Running two relays without coordination.** Both read the same pending rows and publish everything twice. Use `SELECT ... FOR UPDATE SKIP LOCKED`, partition the outbox between relays, or elect a single leader.
7. **Never cleaning up the outbox**, so the table grows without limit and the relay's query gets slower every day.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| commits entity and event together | The core guarantee. |
| writes nothing if the transaction throws | Atomicity, and the error is not swallowed. |
| per-aggregate seq without gaps | Sequence numbers must follow committed data only. |
| `tx.get` reads own writes | Read-your-writes inside a transaction. |
| relay publishes in order | Basic relay, and a second run publishes nothing. |
| failed event retried next run | `attempts` and `lastError` are recorded. |
| blocks only the same aggregate | Ordering without stalling everyone (mistake 4). |
| dead letters after maxAttempts | Poison message handling (mistake 5). |
| lost acknowledgement causes a duplicate | Shows why the outbox is at-least-once, with the same id both times. |
| handler runs once per id | The inbox. |
| failed handler can be retried | Mistake 3. |
| concurrent duplicate deliveries | A race that a plain `Set` check misses. |
| end to end, no double charge | At-least-once plus inbox gives effectively-once. |

## How to test

```bash
cd practice/sde
npm test -- 044
npx vitest 044                  # watch mode
npx vitest run 044 -t "L2"      # one level
npm run test:solution -- 044
```

## Follow-up questions to expect

- **"Polling the outbox table every second is wasteful. Alternatives?"** Use change data capture: Debezium reads the database's write-ahead log (Postgres) or binlog (MySQL) and streams new outbox rows to Kafka. It has lower latency and no polling queries. The trade-off is one more piece of infrastructure to run.
- **"How do you scale the relay?"** Partition the outbox by aggregate id hash and give each relay instance a set of partitions, so ordering per aggregate still holds. Or use `FOR UPDATE SKIP LOCKED` so multiple relays claim different rows, accepting that cross-row order within an aggregate then needs care.
- **"Why not just use Kafka transactions?"** Kafka's transactions cover writes to Kafka topics (and consumer offsets), not your Postgres database. They help in Kafka-to-Kafka pipelines, but not with the database-plus-broker dual write.
- **"How long do you keep inbox ids?"** At least as long as duplicates can arrive: the relay's maximum retry window plus the broker's redelivery window. Keep them for a few days with a TTL, or store the last processed `seq` per aggregate instead, which needs only one row per aggregate if events arrive in order.
- **"Is the outbox the same as event sourcing?"** No. With an outbox, the tables are the source of truth and events are notifications. With event sourcing (question 046), the events themselves are the source of truth and state is derived from them.
- **"What if the consumer has side effects outside its database, like sending an SMS?"** You can't make that atomic with the inbox row. Pass an idempotency key (the event id) to the SMS provider if it supports one, or accept rare duplicates for low-risk actions.
