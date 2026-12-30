# 027 · KV store with a write-ahead log: Solution and analysis

## Why interviewers ask this

- **It's the foundation of durable storage.** A write-ahead log (WAL) is how Postgres, MySQL InnoDB (the redo log), SQLite (WAL mode), etcd, Kafka and Redis's append-only file survive crashes. If you can build a small one, you can explain what "the database committed my write" actually means.
- **It's about failure, not the happy path.** The interesting part is what happens when the process dies halfway through a write, or a disk returns a bad byte. Interviewers check whether you think about partial writes, corruption, and the order of operations.
- **It tests careful ordering.** "Log first, then apply" and "snapshot first, then truncate" are small decisions that decide whether data survives.

**At SDE-2 level, they expect you to:** write L1 quickly, add checksums and torn-tail handling with a clear explanation, and explain snapshots, compaction and `fsync` at a whiteboard level.

## The key idea

**Write the change to the log before changing memory.** If the process crashes after the log write, replay redoes the change. If it crashes before, the change never happened, and the caller never got a success response. Either way the store is consistent.

```
 set('a','1')  ──►  log.append("3b1f09c2 {op:set,k:a,v:1}\n")  ──►  map.set('a','1')
                     ▲ durable point (after fsync in real life)

 startup:  map = {} ; for each line in log: apply(line)
```

**A crash can leave half an entry at the end** (a torn write). Disks and file systems don't promise that an append is all-or-nothing. Two defences:

1. **The newline terminator.** An entry without its final `\n` was never finished.
2. **A checksum per entry.** It catches torn writes that happen to include a newline, and bit flips from bad disks or bugs.

```
 good entry    good entry    torn / corrupt     whatever follows
 ───────────┬─────────────┬───────────────────┬────────────────
            ✓             ✓                   ✗ stop here, cut the log at this point
```

Stop at the first bad entry. You can't trust anything after it, because entries after a corrupt one might depend on it.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | log, replay | One JSON entry per line. Append before applying. Failed deletes are not logged. |
| L2 | CRC-32, torn tail | `"<crc hex> <json>\n"`. Replay stops at the first bad entry and cuts the log there so later appends are readable. |
| L3 | snapshot, compaction, recovery | Snapshot = whole state as one checksummed line, written atomically. Write the snapshot, then empty the log. Replay the log on top of the snapshot. |

### Why cut the log after a bad tail?

If you only skip the bad entry in memory, the next `append` goes after the garbage:

```
 good\n  good\n  GARB  new-entry\n
```

On the next restart, replay stops at `GARB` and never reaches `new-entry`. A write that succeeded is lost. Cutting the log at recovery time fixes that. Redis does the same thing (`aof-load-truncated yes`), and Postgres stops replay at the first invalid record.

### Why is "snapshot, then truncate" safe?

There are two possible crash points:

| Crash after… | On restart | Result |
| --- | --- | --- |
| snapshot written, log **not** truncated | load new snapshot, replay old log on top | Same state, because `set` and `delete` are **idempotent**: applying "set a=1" twice gives the same result. |
| nothing written yet | load old snapshot (or none), replay full log | Same state. |

If you truncate first and crash before the snapshot is written, the data is gone. That's why the order matters. In real systems the snapshot is written to a temp file, `fsync`ed, then renamed over the old one (rename is atomic on POSIX file systems). The `write()` method in this exercise stands for that.

### Why throw on a corrupt snapshot?

The log was truncated after the snapshot was written, so the snapshot is the only copy of that data. Starting with an empty store would silently lose everything. Failing loudly lets an operator restore from a backup or a replica.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function encode(payload: string): string {
  return `${crc32(payload).toString(16).padStart(8, '0')} ${payload}\n`;
}

set(key: string, value: string): void {
  this.appendEntry({ op: 'set', k: key, v: value });   // log first
  this.data.set(key, value);                            // then apply
  this.maybeCompact();
}

private replay(): RecoveryInfo {
  const raw = this.log.read();
  let pos = 0, applied = 0;
  while (pos < raw.length) {
    const nl = raw.indexOf('\n', pos);
    if (nl === -1) break;                               // torn: never finished
    const payload = decode(raw.slice(pos, nl));         // null if the checksum is wrong
    const entry = payload === null ? null : parseEntry(payload);
    if (!entry) break;                                  // stop at the first bad entry
    if (entry.op === 'set') this.data.set(entry.k, entry.v); else this.data.delete(entry.k);
    applied++;
    pos = nl + 1;
  }
  const truncatedChars = raw.length - pos;
  if (truncatedChars > 0) this.log.write(raw.slice(0, pos));   // never append after garbage
  return { applied, truncatedChars };
}

checkpoint(): void {
  this.snapshotFile.write(encode(JSON.stringify([...this.data])));   // 1. snapshot (atomic)
  this.log.write('');                                                 // 2. then truncate
}
```

CRC-32 uses the standard reflected polynomial `0xEDB88320` and a 256-entry table, so it processes one byte per step.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `get` | O(1) | |
| `set`, `delete` | O(entry size) | Encode, checksum, append. |
| startup | O(snapshot size + log size) | This is why compaction matters: without it, startup time grows forever. |
| `checkpoint` | O(number of keys) | |
| Space | O(keys) in memory, O(keys + log since checkpoint) on disk | |

## Common mistakes

1. **Applying to memory before logging.** If the append fails (disk full), memory and disk disagree, and a reader may have seen a value that will vanish after restart.
2. **A line format that breaks on newlines in values.** `key=value\n` fails as soon as a value contains `\n`. Escape it, use JSON, or use length-prefixed binary records.
3. **Skipping bad entries and continuing.** Later entries may depend on the lost one, and you've hidden corruption.
4. **Not truncating after a torn tail**, so later writes are lost on the next restart (see above).
5. **Truncating the log before the snapshot is safely written.**
6. **Rewriting a clean log on every startup.** Unnecessary I/O, and a crash during that rewrite could lose data.
7. **Thinking `append` means durable.** Without `fsync`, the data may still be in the OS page cache when the power goes out. Real systems decide how often to `fsync` (every write, every N ms, group commit).

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| one newline-terminated entry per write | The log format contract. Failed deletes are not logged. |
| replay rebuilds state | Basic recovery, including deletes. |
| awkward values | Mistake 2. |
| crc32 check value | Your CRC is the standard one, so other tools can verify your files. |
| torn final entry | Newline-terminator detection, and the log is cut back to a clean prefix. |
| new writes after recovery | Mistake 4. |
| flipped character | The checksum catches corruption that still parses as JSON. |
| stops at the first bad entry | Mistake 3. |
| clean log untouched | Mistake 6. |
| checkpoint and reopen | Snapshot load works and the log is empty. |
| snapshot plus tail | Recovery = snapshot, then log entries after it, including deletes. |
| crash between snapshot and truncate | The ordering argument above, tested directly. |
| corrupt snapshot throws | Fail loudly instead of losing data. |
| `compactEvery` | Automatic compaction keeps the log bounded. |

## How to test

```bash
cd practice/sde
npm test -- 027
npx vitest 027                  # watch mode
npx vitest run 027 -t "L2"      # one level
npm run test:solution -- 027
```

## Follow-up questions to expect

- **"When do you call `fsync`?"** After every write is safest and slowest. Group commit batches the writes of many concurrent requests into one `fsync`, which is what Postgres does. Redis offers `appendfsync always | everysec | no`. The choice is a trade-off between throughput and how many seconds of writes you can lose.
- **"Operations that aren't idempotent, like `increment`?"** Replaying "increment" twice gives the wrong answer. Either log the result (`set counter=6`) instead of the operation, or give every entry a sequence number (an LSN) and store the last applied LSN in the snapshot, so replay skips entries already included.
- **"How do replicas use this?"** Ship the log to followers and have them replay it. Postgres streaming replication, MySQL binlog replication and Raft's replicated log (etcd) all work like this. The WAL becomes the source of truth and the tables are a cache of it.
- **"The log is huge and startup is slow."** Checkpoint more often, take snapshots in the background (Redis forks a child process for `BGREWRITEAOF`), or split the log into segments so old segments can be deleted after a checkpoint.
- **"Why a CRC and not SHA-256?"** CRC-32 is very fast and designed to catch accidental errors like torn writes and bit flips. It doesn't protect against deliberate tampering. For that you'd use a cryptographic hash or a MAC, at a higher cost per entry.
