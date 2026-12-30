# 018 · Pub/sub broker with topics

**Topic:** messaging, routing, backpressure · **Asked at:** Uber, Zomato, Swiggy, Confluent, PhonePe, Hotstar

Build an in-memory publish/subscribe broker. Publishers send messages to a **topic** such as `orders.eu.created`. Subscribers receive every message whose topic matches their **pattern**. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 018                  # your code
npm run test:solution -- 018     # the reference solution
```

A topic is one or more **words** joined by dots. Words are non-empty.

---

## L1 · Exact topics

```ts
const broker = new Broker<Order>();
const sub = broker.subscribe('orders.created', (order, topic) => sendEmail(order));
broker.publish('orders.created', order);   // returns 1: one subscriber got it
sub.unsubscribe();
```

- `subscribe(pattern, handler)` returns a `Subscription` with `pattern`, `unsubscribe()` and `stats()` (L3).
- `publish(topic, message)` calls `handler(message, topic)` for every matching subscription, in the order they subscribed, and returns how many subscriptions matched. In L1, a pattern matches only the identical topic.
- Delivery to a sync handler happens **inside** `publish`.
- `unsubscribe()` stops delivery. Calling it twice is harmless. `subscriberCount()` returns the number of active subscriptions.
- A subscription added during a `publish` doesn't receive that message.
- **Validation (`RangeError`):** an empty topic, an empty word (`a..b`), any `*` or `#` in a **published** topic, or a pattern where `*` or `#` is part of a word (`ord*.x`).

## L2 · Wildcards, the way RabbitMQ does them

- In a pattern, `*` matches **exactly one** word, and `#` matches **zero or more** words.

| Pattern | Matches | Doesn't match |
| --- | --- | --- |
| `orders.*` | `orders.created` | `orders`, `orders.eu.created` |
| `orders.#` | `orders`, `orders.created`, `orders.eu.created` | `payments.created` |
| `a.#.z` | `a.z`, `a.b.c.z` | `a.b.c` |
| `#` | everything | |

- Export `topicMatches(pattern, topic): boolean`, which applies the same validation.
- A subscription receives each message at most once.
- Matching must stay fast for patterns with many `#` words (no exponential backtracking).

## L3 · Per-subscriber buffers and backpressure

- `subscribe(pattern, handler, { bufferSize = Infinity, onDrop })`. `bufferSize` must be an integer `>= 1` (or `Infinity`), or throw a `RangeError`.
- A handler may return a promise. Each subscription handles **one message at a time**: while a handler's promise is pending, new messages wait in that subscription's buffer, in order. Sync handlers still run inside `publish`.
- When a new message arrives and the buffer already holds `bufferSize` waiting messages, **drop the oldest waiting one** and call `onDrop(message, topic)`. (The message being handled right now doesn't count as waiting.)
- One slow subscriber must not slow down any other subscriber.
- If a handler throws or rejects, count it and carry on with the next message.
- `stats()` returns `{ delivered, dropped, failed, pending }`: `delivered` counts handler calls, `pending` is the number of messages waiting in the buffer.
- `unsubscribe()` also throws away that subscription's waiting messages.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
