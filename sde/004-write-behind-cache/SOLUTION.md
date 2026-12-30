# 004 · Write-behind cache: Solution and analysis

## Why interviewers ask this

- **It's a classic trade-off question.** Write-through (save to the database on every write) is safe but slow. Write-behind is fast but can lose data if the process dies. Interviewers want to hear you name the trade-off and say when each one is acceptable: view counters and "last seen" timestamps yes, payments no.
- **It tests async correctness.** The hard part isn't batching. It's what happens when a write arrives *while* a batch is being saved, and making sure an old value never overwrites a newer one in the database.
- **It shows up everywhere.** Database buffer pools write dirty pages back later. Analytics pipelines batch events. Game backends batch player state. Kafka producers batch messages (`linger.ms`, `batch.size`).

**At SDE-2 level, they expect you to:** build L1 and L2 cleanly, find the "write during flush" race yourself, keep per-key ordering, and explain the durability risk and how to reduce it.

## The key idea

Keep the data and the "what still needs saving" record separately, and give every write a **version number**.

```
data:  a -> 3, b -> 1
dirty: a -> v7, b -> v5        (key -> version of the latest unsaved write)

flush starts: snapshot = [(a, 3, v7), (b, 1, v5)]  -> persist([...])
meanwhile:    set(a, 4)  -> dirty: a -> v8
persist OK:   a: dirty version is v8, not v7 -> stays dirty   (4 is not saved)
              b: dirty version is v5 == v5 -> clean
```

The version check is what makes the race safe. Without it, you'd mark `a` clean after saving `3`, and the value `4` would never reach the database.

**Coalescing** comes for free: `dirty` is a map, so ten writes to `a` leave one entry. `Map.set` on an existing key keeps its position, so the order is "first became dirty".

## L1 → L2 → L3: how the design grows

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `set`, `get`, dirty tracking, `flush` | Separate `data` and `dirty` maps. Clean a key only after `persist` resolves. |
| L2 | batching, coalescing, auto flush, one flush at a time | Snapshot plus versions. Serialize flushes. Queue at most one follow-up flush and share its promise. |
| L3 | retry with backoff, per-key order, stats | Retry each batch with an injected `sleep`. Stop at the first batch that keeps failing. Serial flushes give per-key order. |

### Why only one flush at a time

If two flushes run in parallel, the first could be saving `a = 3` while the second saves `a = 4`. Networks and databases don't promise the order in which these finish, so the database might end with `3`. Running flushes one after another guarantees a newer value is persisted after an older one.

### Why queue only one follow-up flush

While a flush runs, every `set` past the batch size calls `flush()`. Without sharing, you'd queue hundreds of flushes. The queued flush takes its snapshot when it *starts*, so a single queued flush already includes every write made before then. All callers can share it.

### Why stop at the first batch that fails

If batch 1 fails and batch 2 succeeds, the database holds a mix of old and new state with gaps. Stopping keeps things simple: everything from the failed batch onwards stays dirty and is retried on the next flush.

### Why inject `sleep`

Backoff delays of 100, 200, 400 ms would make tests slow. With an injected `sleep`, the test checks the delays it was asked for (`[100, 200]`) and finishes instantly.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
set(key: K, value: V): void {
  this.data.set(key, value);
  this.dirty.set(key, ++this.version);
  if (this.dirty.size >= this.batchSize) this.flush().catch((err) => this.onError?.(err));
}

flush(): Promise<void> {
  if (!this.running) return this.start();
  if (!this.queued) {
    this.queued = this.running.catch(() => {}).then(() => { this.queued = null; return this.start(); });
  }
  return this.queued;
}

private async flushNow(): Promise<void> {
  const snapshot = [...this.dirty].map(([key, version]) => ({ key, value: this.data.get(key) as V, version }));
  for (let i = 0; i < snapshot.length; i += this.batchSize) {
    const chunk = snapshot.slice(i, i + this.batchSize);
    await this.persistWithRetry(chunk.map(({ key, value }) => ({ key, value })));
    for (const { key, version } of chunk) {
      if (this.dirty.get(key) === version) this.dirty.delete(key);   // only if not rewritten meanwhile
    }
    this.persisted += chunk.length;
  }
}

private async persistWithRetry(batch: PersistItem<K, V>[]): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try { await this.persist(batch); return; }
    catch (err) {
      this.failedAttempts++;
      if (attempt >= this.maxRetries) throw err;
      await this.sleep(this.baseDelayMs * 2 ** attempt);
    }
  }
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `get`, `set`, `isDirty`, `dirtyCount` | O(1) | |
| `flush` | O(d) plus the persist calls | d = dirty keys. About d / batchSize `persist` calls. |
| Space | O(n + d) | All data plus the dirty versions. |

## Common mistakes

1. **Clearing the dirty flag for the whole key after persist**, without checking whether it was rewritten during the flush. That loses writes silently.
2. **Clearing dirty flags before `persist` resolves.** If persist fails, the data is lost.
3. **Running flushes in parallel**, so an older value can land in the database after a newer one.
4. **Starting a new flush for every `set` past the threshold**, which piles up hundreds of queued flushes.
5. **Fire-and-forget flush without `.catch`.** An unhandled rejection crashes Node by default.
6. **Retrying without backoff.** Hammering a struggling database makes the outage worse.
7. **Not saying out loud that data can be lost.** In an interview, the durability trade-off matters as much as the code.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| reads see writes immediately | The point of write-behind: memory is the source of truth for reads. |
| flush persists in first-dirty order | Basic flush, with a defined order. |
| flush with nothing dirty | No pointless database calls. |
| failed persist leaves entries dirty | Mistake 2. |
| repeated writes coalesce | Ten writes become one item with the latest value. |
| auto flush at batchSize | The threshold triggers synchronously when nothing else is running. |
| splits a large flush into batches | Writes pile up during a slow flush and go out in chunks. |
| a write during an in-flight persist stays dirty | Mistake 1, the main race. |
| auto flush errors go to onError | Mistake 5. |
| retries with backoff | Exact delays through an injected `sleep`. |
| gives up after maxRetries | Data stays dirty, and the error reaches the caller. |
| writes to a key stay in order | Mistake 3. |
| flush calls share a single queued flush | Mistake 4. |

## How to test

```bash
cd practice/sde
npm test -- 004
npx vitest 004                  # watch mode
npx vitest run 004 -t "L2"      # one level
npm run test:solution -- 004
```

## Follow-up questions to expect

- **"The process crashes with 10,000 dirty keys. What's lost, and how do you stop that?"** Everything dirty is lost. To reduce the risk, write each change to an append-only log on disk (a write-ahead log, or WAL) before acknowledging it, and replay the log on startup. Or put writes into a durable queue such as Kafka and let consumers write to the database. Redis's AOF (append-only file) setting is the same idea.
- **"Write-behind, write-through or write-around?"** Write-through saves to the database on every write: simple and safe, but slow. Write-around writes only to the database and lets the cache fill on reads. Write-behind is for high write volume where losing a few seconds of data is acceptable, like counters and presence.
- **"Two servers write the same key."** Each has its own dirty copy, and whichever flushes last wins. Fix it by sending all writes for a key to one owner (consistent hashing, question 008), by storing increments instead of values (`UPDATE ... SET views = views + 7`), or by attaching a version and making the database reject older ones.
- **"How do you flush on shutdown?"** Listen for `SIGTERM`, stop accepting writes, call `flush()` and wait for it (with a timeout), then exit. Kubernetes gives a grace period before it kills the pod.
- **"What should persist look like on the database side?"** One bulk upsert per batch (`INSERT ... ON CONFLICT DO UPDATE` in Postgres) inside a transaction, and safe to repeat. A retry can resend a batch that actually succeeded the first time, so the write must be idempotent.
