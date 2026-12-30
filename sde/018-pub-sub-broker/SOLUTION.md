# 018 · Pub/sub broker with topics: Solution and analysis

## Why interviewers ask this

- **Pub/sub is how services talk without knowing about each other.** The order service publishes `orders.created`, and the email, analytics and inventory services each subscribe. Adding a new consumer doesn't require changing the publisher. RabbitMQ topic exchanges, Google Pub/Sub, AWS SNS, Redis Pub/Sub, NATS and MQTT all work on this idea.
- **Wildcard matching is a neat algorithm question inside a design question.** `#` matching zero or more words is the same problem as glob matching, and the naive recursive version is exponential in the worst case.
- **Backpressure is the SDE-2 part.** What happens when one subscriber is slow? If you don't decide, the answer is "memory grows until the process dies".

**At SDE-2 level, they expect you to:** build L1 and L2 cleanly, explain the `#` matching with memoisation or a trie, and discuss slow consumers, delivery guarantees and what a real broker adds (persistence, acknowledgements, fan-out across machines).

## The key idea

Split topics and patterns into words and match word by word:

```
pattern:  orders . # . created
topic:    orders . eu . west . created

match(i, j):                           i = pattern word, j = topic word
  pattern finished      → topic must be finished too
  pattern[i] == '#'     → match(i+1, j)        (# matches zero words)
                          or match(i, j+1)     (# eats one more word)
  topic finished        → false
  pattern[i] == '*' or equals topic[j] → match(i+1, j+1)
```

The two `#` choices branch, so a pattern like `#.#.#.#.x` against a long topic would try a huge number of paths. Memoising `(i, j)` caps the work at `patternWords × topicWords`.

For L3, each subscription gets its own buffer and a `busy` flag:

```
publish ──► sub A buffer [m3 m4]   busy (handling m2)   ← slow
        └─► sub B buffer []        idle → handles m4 at once
```

Subscriptions never share a queue, so a slow one can't block the others.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Exact topics, unsubscribe, validation | A list of subscriptions. `publish` filters a snapshot, so changes during delivery don't affect it. |
| L2 | `*` and `#` | Word-level matching with memoisation. Pre-split each pattern once at subscribe time. |
| L3 | Buffers, async handlers, drop-oldest, stats | Each subscription delivers one message at a time. When full, drop the oldest waiting message. Errors are counted, not thrown back to the publisher. |

### Why drop the oldest?

For most live data (prices, locations, dashboards), the newest value is what matters, and an old one is useless by the time it's processed. Other policies exist and are worth naming: **drop newest** (reject new messages, like a full queue returning an error), **block the publisher** (true backpressure, as in TCP or Node streams), and **spill to disk** (Kafka and RabbitMQ lazy queues). The right one depends on whether losing data or slowing down the producer is worse.

### Why don't handler errors reach the publisher?

The publisher shouldn't care whether the email service has a bug. Pub/sub decouples them. Errors are counted per subscription so they can be monitored. A real broker would retry and then dead-letter the message (see question 019).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function matchWords(p: string[], t: string[]): boolean {
  const memo = new Map<number, boolean>();
  const go = (i: number, j: number): boolean => {
    const key = i * (t.length + 1) + j;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    let result: boolean;
    if (i === p.length) result = j === t.length;
    else if (p[i] === '#') result = go(i + 1, j) || (j < t.length && go(i, j + 1));
    else if (j === t.length) result = false;
    else result = (p[i] === '*' || p[i] === t[j]) && go(i + 1, j + 1);
    memo.set(key, result);
    return result;
  };
  return go(0, 0);
}
```

```ts
// One subscription (L3)
offer(message: T, topic: string): void {
  this.buffer.push({ message, topic });
  if (this.buffer.length > this.bufferSize) {
    const old = this.buffer.shift()!;          // drop-oldest
    this.dropped++;
    this.onDrop?.(old.message, old.topic);
  }
  this.drain();
}

private drain(): void {
  while (!this.busy && this.active && this.buffer.length > 0) {
    const { message, topic } = this.buffer.shift()!;
    this.delivered++;
    let result: unknown;
    try { result = this.handler(message, topic); } catch { this.failed++; continue; }
    if (result instanceof Promise) {
      this.busy = true;                          // wait before delivering the next one
      result.then(() => this.settle(), () => { this.failed++; this.settle(); });
    }
  }
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `subscribe` | O(p) | `p` = pattern words (split once). |
| `publish` | O(S × p × t) | `S` subscriptions, each matched with the memoised matcher. |
| `topicMatches` | O(p × t) | Thanks to memoisation. |
| Buffer push, drop | O(1) amortised | `shift()` is O(n) in theory; use a ring buffer for large buffers. |
| Space | O(S × bufferSize) | |

**Scaling past a list of subscriptions.** With 100,000 subscriptions, matching each one on every publish is too slow. Real brokers build a **trie of pattern words**: walk the topic through the trie, following the exact-word child, the `*` child and the `#` child at each step. RabbitMQ's topic exchange works this way. Then publish costs roughly the size of the topic times the number of wildcard branches, not the number of subscriptions.

## Common mistakes

1. **Using regex built from the pattern without escaping.** A dot in a pattern is a regex wildcard, so `orders.created` would match `ordersXcreated`. Splitting into words avoids the whole class of bug.
2. **Treating `#` as "one or more" words.** In AMQP it's zero or more, so `orders.#` matches `orders`.
3. **Exponential backtracking** on multiple `#` words. Memoise.
4. **A single shared queue for all subscribers.** One slow consumer blocks everyone (head-of-line blocking).
5. **Unbounded buffers.** Memory grows without limit when a consumer falls behind. Pick a policy and a limit.
6. **Letting a handler error escape from `publish`.** The publisher crashes because of a consumer bug.
7. **Iterating the live subscriber list** while handlers subscribe or unsubscribe.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| delivers to all subscribers in order | Basic fan-out. |
| no delivery to other topics | Exact matching, including a prefix topic. |
| unsubscribe | Removal and idempotency. |
| malformed topics | Validation rules for publish and subscribe. |
| subscriber added during publish | Snapshot rule (mistake 7). |
| `*` matching | Exactly one word. |
| `#` matching | Zero or more words (mistake 2). |
| `#` in the middle, mixed with `*` | The recursive cases. |
| broker routes with wildcards | Once per matching subscription. |
| many `#` words stay fast | Mistake 3. A non-memoised matcher takes far too long here. |
| async handler, one at a time | Per-subscription sequencing. |
| full buffer drops the oldest | Drop policy, `onDrop`, and exact stats. |
| slow subscriber doesn't block a fast one | Mistake 4. |
| errors counted, delivery continues | Mistake 6, for sync and async handlers. |
| invalid `bufferSize`, unsubscribe clears pending | Validation and clean-up. |

## How to test

```bash
cd practice/sde
npm test -- 018
npx vitest 018                  # watch mode
npx vitest run 018 -t "L2"      # one level
npm run test:solution -- 018
```

## Follow-up questions to expect

- **"What delivery guarantee does this give?"** At most once: if the process crashes, buffered messages are lost, and dropped messages are gone. For at-least-once you need persistence and acknowledgements (question 019). Exactly-once in practice means at-least-once delivery plus idempotent consumers (question 011).
- **"Pub/sub vs a queue?"** In pub/sub, every subscriber gets every matching message (fan-out). In a queue, each message goes to one of several competing consumers (work sharing). Kafka does both with **consumer groups**: each group gets every message, and within a group each partition goes to one consumer.
- **"How do you keep order?"** Within one subscription, this broker keeps publish order. Across machines, order is only guaranteed per partition or per key, as in Kafka (key → partition) or SQS FIFO (message group ID).
- **"How would you run this across many servers?"** Use Redis Pub/Sub for simple fire-and-forget fan-out, or Kafka, RabbitMQ, NATS or Google Pub/Sub when you need durability. For WebSocket fan-out (chat, live scores), each server subscribes to the broker for the topics its connected users care about.
- **"How do you choose bufferSize?"** From how much lag you can accept and how much memory you have: `bufferSize × message size × subscriptions` must fit. Monitor `dropped` and `pending`: a growing `pending` means the consumer is too slow and needs to scale out.
