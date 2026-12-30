# 094 · Stream deduplication: Solution and analysis

## Why interviewers ask this

- **Duplicates are normal in distributed systems.** Kafka, SQS, RabbitMQ and webhooks deliver *at least once*: if an acknowledgement is lost, the message is sent again. Payment webhooks from Razorpay or Stripe can arrive twice, and mobile clients retry when the network drops. Someone has to make sure an order isn't created twice.
- **The real question is memory.** "Use a Set" is correct and runs out of memory after a few days of traffic. The interview moves through the trade-offs: keep less for less time (L2), or keep a fuzzy summary in fixed memory (L3).
- **It tests whether you can reason about guarantees.** Which mistakes can each design make? A forced eviction lets a duplicate through. A Bloom filter false positive drops a *real* event. Interviewers want you to say which error the business can live with.

**At SDE-2 level, they expect you to:** write L1 and L2 cleanly, explain why the window and memory bound are needed, and explain how a Bloom filter works, how it's sized and what false positives mean for the product. Rotating windows are a strong bonus.

## The key idea

Three designs, each trading accuracy for memory:

```
 design           memory                    can wrongly accept a dup?   can wrongly drop a new event?
 Exact Set        grows forever             no                          no
 Window + cap     ≤ maxKeys                 yes, after a forced evict   no
 Rotating Bloom   fixed bits                no (inside windowMs)        yes, with probability ≈ p
```

The window deduper keeps ids in a `Map` in the order they were accepted. Since time only moves forward, that's also time order, so expired ids are always at the front:

```
 Map (oldest first):  a@0  b@50  c@120  d@130        now = 160, windowMs = 100
                      ^^^^^^^^^
                      expired: delete from the front, stop at c (120 + 100 > 160)
```

Rotating Bloom filters, with `windowMs = 100`:

```
 window:     0            1            2
 time:   0 ──────── 100 ──────── 200 ──────── 300
             [ current ]
                         [ current ]
             [ previous ]            ← checked too
 'a' added at t = 90 (window 0): still found at t = 189 (window 1, in previous)
                                 gone at t = 200 (window 2: window 0's filter is dropped)
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Exact dedupe | A `Set`. Keep the first occurrence. Accept any iterable so it works on streams. |
| L2 | Time window and `maxKeys` | A `Map` in insertion order gives O(1) amortised expiry from the front and O(1) oldest-first eviction. Duplicates don't refresh the window. |
| L3 | Bloom filter, rotation | Fixed-size bit arrays sized from `n` and `p`. Two filters give a sliding window without deleting from a Bloom filter (which you can't do). |

### Why duplicates don't extend the window

If a producer keeps retrying every 50 ms with a 100 ms window, refreshing on each duplicate would keep the id alive forever and reject a genuinely new event with the same id much later. Measuring from the first acceptance gives a clear guarantee: "the same id within 100 ms of the original is dropped". Both choices exist in practice; say which one you picked.

### How a Bloom filter works

A bit array of `m` bits and `k` hash functions. `add` sets the `k` bits the key hashes to. `has` checks that all `k` are set. If any bit is 0 the key was definitely never added. If all are 1, it was *probably* added, because other keys might have set those bits. More bits per item means fewer false positives. The formulas `m = -n ln p / (ln 2)²` and `k = (m/n) ln 2` give the smallest filter for a target rate `p`. That works out to about 9.6 bits per item for 1%, whatever the size of the keys. A Set of UUID strings needs well over 50 bytes per item in a JavaScript engine.

**Double hashing.** Computing `k` independent hashes is slow. The Kirsch–Mitzenmacher trick computes two hashes and uses `h1 + i·h2` for `i = 0..k-1`. In practice it gives the same false positive rate.

### Why two filters?

You can't delete from a Bloom filter, because a bit may be shared by many keys. So you can't expire one key. Instead you expire a whole window: throw away the older filter and start a new one. Checking both filters means an id is remembered for between `windowMs` and `2 × windowMs`. With more, smaller filters (say 10 slices) the upper bound tightens, at the cost of more lookups.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// WindowDeduper
accept(id: string): boolean {
  const t = this.now();
  this.expire(t);
  if (this.firstSeen.has(id)) return false;           // duplicates don't extend the window
  this.firstSeen.set(id, t);
  if (this.firstSeen.size > this.maxKeys) {
    const oldest = this.firstSeen.keys().next().value as string;
    this.firstSeen.delete(oldest);
    this.forced++;
  }
  return true;
}
private expire(t: number): void {
  for (const [id, seenAt] of this.firstSeen) {
    if (seenAt + this.windowMs > t) break;              // the rest are newer
    this.firstSeen.delete(id);
  }
}

// BloomFilter: k positions from two hashes
const h1 = fnv1a(key, 0);
const h2 = fnv1a(key, 0x5bd1e995) | 1;
for (let i = 0; i < this.hashes; i++) out.push(((h1 + Math.imul(i, h2)) >>> 0) % this.bits);

// RotatingBloomDeduper
private rotate(): void {
  const e = Math.floor(this.now() / this.windowMs);
  if (e <= this.epoch) return;
  if (e === this.epoch + 1) { this.previous = this.current; this.current = this.fresh(); }
  else { this.previous = this.fresh(); this.current = this.fresh(); }
  this.epoch = e;
}
```

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| `ExactDeduper.accept` | O(1) | O(distinct ids), unbounded |
| `WindowDeduper.accept` | O(1) amortised (each id is expired once) | O(min(maxKeys, ids in window)) |
| `BloomFilter.add` / `has` | O(k), with k usually 5 to 10 | m bits, fixed |
| `RotatingBloomDeduper.accept` | O(k), plus O(m) on the call that rotates (allocating a new filter) | 2m bits, fixed |

## Common mistakes

1. **An unbounded Set in a long-running consumer.** It works in testing and runs the pod out of memory in production a week later.
2. **Scanning every key to expire old ones** on each event. That's O(n) per event. Use insertion order (or a queue of timestamps) and stop at the first live entry.
3. **Refreshing the timestamp on duplicates** without meaning to, so a chatty retrier keeps an id alive forever.
4. **Forgetting what a forced eviction means.** It's not just a memory detail: it lets duplicates through. Expose a counter and alert on it.
5. **Using a Bloom filter where a false positive is unacceptable.** A false positive *drops a real event*. For payments, use exact dedupe in a database with a unique constraint. Bloom filters suit analytics, ad impressions and crawlers.
6. **Trying to delete from a Bloom filter** by clearing bits. That creates false negatives for other keys. Use rotation, or a counting Bloom filter.
7. **Weak or correlated hashes**, for example `k` hashes that are all the same hash plus a constant. The positions collide and the real false positive rate is far above the target. The test measures it.
8. **Rotating by "time since last rotation"** instead of window numbers. After a long quiet gap you rotate once and keep stale data that should have been dropped.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| accepts the first time only, keeps the first occurrence | Basic exact semantics, and which duplicate wins. |
| empty input, generators | Works on any iterable, not just arrays. |
| case-sensitive, empty string | Ids are opaque strings; no accidental normalising. |
| rejects inside the window, accepts at exactly `windowMs` | The boundary of the window. |
| duplicates don't extend the window | Mistake 3. |
| expired keys stop counting | Expiry actually frees memory. |
| `maxKeys` with forced evictions | The memory bound holds, the oldest goes first, and the cost (a duplicate let through) is visible. |
| expiry isn't a forced eviction | The counter means what it says. |
| 100k events quickly, with an exact accepted count | Expiry is amortised O(1), and the window logic is right at scale. |
| no false negatives | The core Bloom filter guarantee. |
| `optimal()` and the measured rate | Sizing formula, and the hashes are good enough in practice. |
| duplicate across a rotation, forgotten after two windows, long gap | The window guarantees of the rotating design. |
| memory stays fixed | The reason for using Bloom filters at all. |

## How to test

```bash
cd practice/sde
npm test -- 094
npx vitest 094                  # watch mode
npx vitest run 094 -t "L2"      # one level
npm run test:solution -- 094
```

## Follow-up questions to expect

- **"Many consumer instances. Where does the dedupe state live?"** Partition the stream by id (Kafka partitions by key), so all copies of one id go to the same consumer and its local state is enough. Otherwise use shared state: Redis `SET key 1 NX EX 600` is an atomic "accept if new, with expiry", or a database unique constraint for exact, durable dedupe.
- **"The consumer restarts and loses its in-memory state."** Duplicates in the restart window get through. Snapshot the state with the consumer offset (Flink and Kafka Streams do this with checkpoints), or keep it in Redis or the database. Making the downstream write idempotent (an upsert keyed by event id) is the most robust fix.
- **"Isn't Kafka exactly-once?"** Kafka's exactly-once covers reading from and writing to Kafka inside one transaction. Side effects outside Kafka, such as charging a card or sending an email, still need idempotency keys.
- **"Events arrive out of order. Which timestamp do you use?"** Processing time (when you see it) is simple and is what this solution uses. Event time (when it happened) needs watermarks to decide when a window is closed. Mention this distinction from stream processing frameworks like Flink.
- **"Bloom filter vs Cuckoo filter vs HyperLogLog?"** A Cuckoo filter also answers "seen before?", supports deletion and is often smaller at low false positive rates. HyperLogLog answers a different question, "how many distinct ids?", in about 12 KB in Redis's implementation, and can't tell you whether a given id was seen.
- **"How do you choose the false positive rate?"** Work backwards from cost. At 1% and 10 million events a day, about 100,000 real events are dropped each day. For ad impressions that may be fine. For orders it's not, so you use exact dedupe there.
