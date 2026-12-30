# 097 · Ring buffer and log tail: Solution and analysis

## Why interviewers ask this

- **It tests whether you can do index arithmetic without bugs.** The whole structure is a head index, a count, and `% capacity`. Off-by-one errors at the wrap point are common, and interviewers watch for them.
- **It's a real building block.** The Linux kernel log (`dmesg`) is a ring buffer. So are the LMAX Disruptor (a high-throughput Java queue), audio and network driver queues, flight-recorder style "last 10,000 events" buffers in observability agents, and the recent-logs view in many dashboards.
- **L2 asks a design question with no single right answer.** When the buffer is full, do you drop old data, drop new data, or push back on the producer? Each choice is right somewhere: metrics prefer fresh data, audit logs must never drop silently, and job queues often want back-pressure.
- **L3 is a small version of Kafka.** Global sequence numbers (Kafka calls them offsets), consumers that track their own position, retention that deletes old data, and producers that number their messages so retries don't create duplicates (Kafka's idempotent producer works on the same idea). Interviewers use it to see if you understand how log-based systems work.

**At SDE-2 level, they expect you to:** write L1 with O(1) operations in about 10 minutes, explain the overflow trade-offs in L2, and in L3 notice that a global sequence number turns "where is entry s?" and "did this reader fall behind?" into simple arithmetic.

## The key idea

Keep a fixed array, the index of the oldest item (`head`), and how many items there are (`count`).

```
 capacity 5, after pushing 1..7 with overwrite:

 index:   0   1   2   3   4
 slots: [ 6 | 7 | 3 | 4 | 5 ]
                  ▲
                 head=2, count=5

 oldest → newest: slots[(head + i) % 5] for i = 0..4  →  3 4 5 6 7
```

- **push (not full):** write at `(head + count) % capacity`, then `count++`.
- **push (full, overwrite):** write at `head` (the oldest slot), then move `head` forward. `count` stays the same.
- **shift:** read `slots[head]`, clear it, move `head` forward, `count--`.

Storing `count` (not a separate tail index) avoids the classic ambiguity where `head === tail` could mean empty or full.

### L3: global sequence numbers make everything arithmetic

Every stored entry gets `seq = 1, 2, 3, ...`. With a fixed capacity:

- entry `s` always lives at slot `(s - 1) % capacity`
- the entries still present are `oldestSeq = max(1, lastSeq - capacity + 1)` up to `lastSeq`

A reader stores only `next`, the seq it wants next. On `poll`:

```
 if next < oldestSeq:   missed = oldestSeq - next;  next = oldestSeq
 read slots for next..lastSeq (up to max)
```

No locks, no per-reader copies, no scanning.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | push, shift, toArray, overwrite | Array plus `head` and `count`. O(1) everything. Clear slots on `shift` so old objects can be garbage collected. |
| L2 | `tail`, iterator, policies, `dropped` | `tail` indexes from `count - n` directly instead of copying everything. A generator for `Symbol.iterator`. The policy is fixed at construction. |
| L3 | `LogBuffer`, producer sequence numbers, readers | Global `seq` gives the slot and the overwrite check by arithmetic. Per-producer last-seen map for dedupe and gap detection. Readers are closures holding one number. |

### Why is `push` under `'reject'` a `false` and not an exception?

Dropping on overflow is normal under load for things like debug logs and metrics. Exceptions are for situations the caller must handle. `'throw'` exists for callers who do want to be forced to handle it, for example to slow down the producer (back-pressure).

### Why ignore duplicates but throw on gaps?

A duplicate is what a network retry looks like: the producer didn't get an acknowledgement, so it sends again. Silently ignoring it gives exactly-once storage. A gap means a message was lost on the way, and the log can't fix that by itself, so it must tell someone. Kafka's idempotent producer makes the same distinction (duplicate versus out-of-order sequence).

### Why tell readers how much they missed?

Silent data loss is the worst kind. A log shipper that fell behind during a traffic spike should record "dropped 4,000 lines" rather than pretend nothing happened. Kafka consumers get an "offset out of range" error in the same situation.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
push(item: T): boolean {
  if (this.isFull) {
    if (this.policy === 'throw') throw new BufferFullError(this.capacity);
    this.droppedCount++;
    if (this.policy === 'reject') return false;
    this.slots[this.head] = item;                       // oldest slot becomes newest
    this.head = (this.head + 1) % this.capacity;
    return true;
  }
  this.slots[(this.head + this.count) % this.capacity] = item;
  this.count++;
  return true;
}

tail(n: number): T[] {
  const k = Math.min(n, this.count);
  const out: T[] = [];
  for (let i = this.count - k; i < this.count; i++) out.push(this.slots[(this.head + i) % this.capacity] as T);
  return out;
}
```

```ts
append(producer: string, producerSeq: number, message: string): LogEntry | null {
  const prev = this.producerLast.get(producer) ?? 0;
  if (producerSeq <= prev) return null;                                  // retry
  if (producerSeq !== prev + 1) throw new SequenceGapError(producer, prev + 1, producerSeq);
  this.producerLast.set(producer, producerSeq);
  const entry = { seq: ++this.last, producer, producerSeq, message };
  this.slots[(entry.seq - 1) % this.slots.length] = entry;
  return entry;
}

poll(max = Infinity): ReadResult {
  let missed = 0;
  const oldest = buf.oldestSeq;
  if (next < oldest) { missed = oldest - next; next = oldest; }
  const entries: LogEntry[] = [];
  while (next <= buf.last && entries.length < max) {
    entries.push(buf.slots[(next - 1) % buf.slots.length]!);
    next++;
  }
  return { entries, missed };
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `push`, `shift`, `size`, `isFull` | O(1) | |
| `toArray`, iteration | O(n) | n = current size |
| `tail(n)` | O(min(n, size)) | |
| `append` | O(1) | One map lookup for the producer. |
| `poll(max)` | O(entries returned) | |
| `lag`, `lastSeq`, `oldestSeq` | O(1) | |
| Space | O(capacity) plus O(producers) | |

## Common mistakes

1. **Using `array.push` and `array.shift`.** `shift` moves every element, so it's O(n). The 500k push test is generous, but the interviewer will still ask.
2. **Tracking `head` and `tail` without `count`.** When `head === tail` you can't tell empty from full. Store `count`, or leave one slot unused on purpose.
3. **Forgetting to move `head` on overwrite.** The next `toArray` then starts at the newest item instead of the oldest.
4. **`tail(n)` returning newest first.** `tail -n` prints in file order.
5. **Not clearing the slot on `shift`.** A ring buffer of large objects then holds onto memory the caller thinks is gone.
6. **In L3, updating the producer's last-seen number before checking for a gap**, so a rejected message still moves the sequence forward.
7. **Storing a copy of entries per reader.** Memory grows with the number of readers. One shared buffer plus a cursor per reader is the point.
8. **Readers silently skipping overwritten entries** instead of reporting `missed`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| insertion order up to capacity | The basic contract and getters. |
| overwrites the oldest | The defining behaviour (mistake 3). |
| shift, including on empty | Removal and the empty case. |
| wraps after mixed push and shift | Index arithmetic across the wrap point. |
| capacity 1, invalid capacity | Boundaries and validation. |
| 500k pushes quickly | O(1) push (mistake 1). |
| tail(n) | Order, n larger than size, n = 0, negative n (mistake 4). |
| iterable | `Symbol.iterator` with spread and `for...of`. |
| reject policy | Old data kept, `false` returned, counted in `dropped`. |
| throw policy | Specific error class, buffer unchanged, usable again after `shift`. |
| dropped counts overwrites | The counter covers both lossy policies. |
| global sequence numbers | One ordering across producers. |
| duplicate producerSeq ignored | Idempotent retries. |
| gap throws SequenceGapError | Error details, and no state change (mistake 6). |
| independent reader cursors | Batching with `max`, `lag`, one reader doesn't affect another. |
| reader falls behind | `missed` and resuming from `oldestSeq` (mistake 8). |
| 'latest' reader | Starting position. |

## How to test

```bash
cd practice/sde
npm test -- 097
npx vitest 097                  # watch mode
npx vitest run 097 -t "L2"      # one level
npm run test:solution -- 097
```

## Follow-up questions to expect

- **"Make it safe for real threads (Java, Go, C++)."** With exactly one producer and one consumer, you can avoid locks: the producer only writes the tail index and the consumer only writes the head index, using atomic loads and stores with the right memory ordering. With many producers, either take a lock, or have each producer claim a slot with an atomic fetch-and-add on a sequence counter, which is how the LMAX Disruptor works.
- **"Why is the capacity often a power of two?"** Then `i % capacity` becomes `i & (capacity - 1)`, which is cheaper, and sequence numbers can grow forever without the index arithmetic changing.
- **"The service restarts. Logs are lost."** An in-memory buffer is a cache, not storage. Ship entries to disk or to a log system (Kafka, Loki, Elasticsearch, CloudWatch) from a reader. The `missed` count is what you alert on when the shipper can't keep up.
- **"Readers are on other machines."** That's Kafka: the log is partitioned and stored on disk, sequence numbers become offsets, and each consumer group commits its offset back to the broker so it can resume after a crash.
- **"Producer sequence numbers grow forever. What about a producer that restarts?"** Give each producer session an id (Kafka calls it a producer id plus epoch). A new session starts at 1 again, and the log tracks last-seen per session. Also forget producers that have been idle for a long time, or the map grows without bound.
- **"Size limit in bytes instead of entries?"** Then slots aren't fixed size. Keep a byte counter and evict from the oldest end until the new entry fits, or allocate a byte array and write length-prefixed records, which is what kernel log buffers and Kafka segment files do.
