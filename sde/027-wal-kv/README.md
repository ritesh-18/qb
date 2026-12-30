# 027 · KV store with a write-ahead log

**Topic:** durability, crash recovery, checksums · **Asked at:** storage and infra teams (Amazon, Confluent, MongoDB, Rubrik, Nutanix)

Make a key-value store survive crashes: write every change to an append-only log **before** applying it, and rebuild the state on startup by replaying the log. Postgres, MySQL, SQLite, Kafka, etcd and Redis (AOF) all rely on this idea. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 027          # your code
npm run test:solution -- 027   # the reference solution
```

The "disk" is a `LogFile` object with `read()`, `append(data)` and `write(data)` (atomic replace). The tests pass in an in-memory file and edit its contents directly to simulate crashes and corruption.

---

## L1 · Append and replay

```ts
const log = memFile();
const db = new WalKV({ log });
db.set('user:1', 'asha');
db.delete('user:1');

const afterRestart = new WalKV({ log });   // replays the log
afterRestart.get('user:1');                // undefined
afterRestart.recovery.applied;             // 2
```

- `set(key, value)`, `get(key)`, `delete(key): boolean`, `size`. Keys and values are strings.
- Every **successful** change appends exactly **one entry** to the log, **ending with `\n`**, before the in-memory map is updated. `delete` of a missing key returns `false` and logs nothing.
- The constructor replays the log from the start to rebuild the map. `recovery.applied` is the number of entries replayed.
- Values can contain anything: newlines, quotes, spaces, emoji, or be empty. Pick an entry format that can't be confused by them (JSON on one line works, because `JSON.stringify` escapes newlines).
- You choose the exact entry format. The tests only rely on "one entry per line".

## L2 · Checksums and torn tails

- Export `crc32(s: string): number`: the standard CRC-32 (the one zip and Ethernet use) over the UTF-8 bytes of `s`. `crc32('123456789')` is `0xcbf43926`. Build the 256-entry lookup table once.
- Store a checksum in every entry, for example `"<8 hex chars> <json>\n"`.
- On replay, an entry is **bad** if it has no final `\n` (a torn write: the process died mid-append), or its checksum doesn't match, or it can't be parsed.
- Replay **stops at the first bad entry**. That entry and everything after it are ignored.
- The log is then cut back to the end of the last good entry, so new appends don't land after garbage. `recovery.truncatedChars` is how many characters were cut (0 for a clean log, and a clean log must not be rewritten).

## L3 · Snapshots and log compaction

- `new WalKV({ log, snapshot })` takes a second `LogFile` for snapshots.
- `checkpoint()` writes the whole current state to the snapshot file (with a checksum), **then** empties the log. Without a snapshot file it throws an `Error` whose message contains `snapshot`.
- On startup: load the snapshot (if the file isn't empty), then replay the log on top of it. `recovery.applied` counts only log entries.
- A crash between writing the snapshot and emptying the log must be harmless: replaying the old log on top of the new snapshot must give the right state.
- A snapshot whose checksum doesn't match throws `CorruptSnapshotError` from the constructor. Never start with silently missing data.
- `compactEvery: n`: once `n` entries have been logged since the last checkpoint, call `checkpoint()` automatically.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
