# 097 · Ring buffer and log tail

**Topic:** data structures, logging, streaming · **Asked at:** Amazon, Uber, Atlassian, Cloudflare, Datadog (observability, infra and platform teams)

A **ring buffer** (also called a circular buffer) is a fixed-size array where new items overwrite the oldest ones once it's full. It's how `dmesg`, in-memory "last N log lines" views, audio drivers and many queues keep bounded memory. Build one, then grow it into a small multi-producer log with readers that can tell when they've fallen behind. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 097                  # your code
npm run test:solution -- 097     # the reference solution
```

---

## L1 · Fixed-size ring buffer

```ts
const b = new RingBuffer<number>(3);
b.push(1); b.push(2); b.push(3);
b.push(4);            // full, so 1 is overwritten
b.toArray();          // [2, 3, 4]  (oldest first)
b.shift();            // 2
b.size;               // 2
```

- `new RingBuffer<T>(capacity, options?)`: `capacity` must be an integer `>= 1`, or the constructor throws a `RangeError`.
- `push(item): boolean` adds an item and returns `true` if it was stored. When full, the default behaviour (policy `'overwrite'`) replaces the **oldest** item.
- `shift(): T | undefined` removes and returns the oldest item, or `undefined` if empty.
- `toArray(): T[]` returns the items from oldest to newest.
- Getters: `size`, `capacity`, `isFull`.
- **`push` and `shift` must be O(1).** Don't use `Array.prototype.shift` or `splice`, which move every element. Keep a head index and wrap with `%`.

## L2 · `tail -n`, iteration and overflow policy

- `tail(n): T[]` returns the newest `n` items, **oldest first** (like `tail -n` on a log file). If `n` is more than `size`, return everything. `n` must be an integer `>= 0`, or throw `RangeError`.
- The buffer is iterable: `[...buffer]` and `for (const x of buffer)` give items from oldest to newest.
- `options.policy` controls what happens when `push` is called on a full buffer:
  - `'overwrite'` (default): replace the oldest item, return `true`.
  - `'reject'`: keep the existing items, drop the new one, return `false`.
  - `'throw'`: keep the existing items and throw a `BufferFullError` (exported from the starter).
- `dropped` (a getter) counts every item lost to overflow: overwritten items under `'overwrite'`, and rejected items under `'reject'`. (Under `'throw'` the caller decides, so nothing counts.)

## L3 · Multi-producer log with reader cursors

Several services write to one shared in-memory log. Several readers (a UI tail, a shipper that sends logs to storage) read from it at their own pace.

- `new LogBuffer(capacity)`: same capacity rule as L1. It always overwrites when full.
- `append(producer, producerSeq, message): LogEntry | null`
  - Each producer numbers its own messages `1, 2, 3, ...`. `producerSeq` must be an integer `>= 1`, or throw `RangeError`.
  - If `producerSeq` is the producer's next number, store the entry and return it.
  - If it's a number already seen for that producer (a retry), ignore it and return `null`.
  - If it skips ahead, throw a `SequenceGapError` (exported from the starter) with `producer`, `expected` and `got` set. Nothing is stored.
  - A stored entry is `{ seq, producer, producerSeq, message }`. `seq` is a **global** sequence number starting at 1, increasing by 1 for each stored entry across all producers.
- `lastSeq`: the seq of the newest entry (`0` when nothing has been stored).
- `oldestSeq`: the seq of the oldest entry still in the buffer (`1` before anything has been overwritten).
- `reader(start = 'earliest'): LogReader` creates an independent cursor. `'earliest'` starts at `oldestSeq`. `'latest'` only sees entries appended after the reader was created.
- `reader.poll(max = Infinity): { entries, missed }` returns up to `max` unread entries, oldest first, and moves the cursor past them. If the writer overwrote entries the reader hadn't read yet, `missed` is how many it lost, and reading continues from `oldestSeq`. Otherwise `missed` is `0`.
- `reader.lag` (a getter) is how many entries the reader hasn't read yet, including ones already overwritten: `lastSeq - nextSeqToRead + 1`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
