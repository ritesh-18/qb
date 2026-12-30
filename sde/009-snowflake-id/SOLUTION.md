# 009 · Distributed ID generator (Snowflake): Solution and analysis

## Why interviewers ask this

- **Every large system needs IDs, and the obvious answers don't scale.** A database auto-increment needs one central database, which becomes a bottleneck and a single point of failure. UUIDv4 is random, 128 bits, and inserts at random places in a B-tree index, which slows writes. Snowflake gives 64-bit, time-sortable IDs with no coordination.
- **It tests bit manipulation and `bigint`.** JavaScript numbers are only exact up to 2⁵³, so a 64-bit ID must be a `bigint` (or a string). Candidates who use `number` produce wrong IDs once the timestamp gets large.
- **The clock edge cases are the real test.** What happens when 5,000 requests arrive in one millisecond, or when NTP moves the clock back 3 ms? Interviewers want you to find these without being asked.

**At SDE-2 level, they expect you to:** explain the bit layout and why each part has its size, write `nextId` correctly with overflow handling, discuss clock skew sensibly, and compare Snowflake with UUIDs and database sequences.

## The key idea

Split 64 bits into three parts so that two IDs can only be equal if they were made by the same worker, in the same millisecond, with the same sequence number. One generator never does that.

```
 0 | 00000000000000000000011110100001001000000 | 0000000101 | 000000000011
 ^   41 bits: ms since custom epoch              10 bits:     12 bits:
 sign bit, always 0                              worker 5     sequence 3
```

- **41 bits of milliseconds** is about 69 years from the epoch. Using a recent custom epoch (instead of 1970) gives you those 69 years from now.
- **10 bits of worker id**: 1,024 generators. Twitter split this into 5 bits of datacenter and 5 bits of machine.
- **12 bits of sequence**: 4,096 IDs per millisecond per worker, about 4 million per second.
- **The top bit stays 0**, so the ID is positive in a signed 64-bit column (Java `long`, Postgres `bigint`).

Because the timestamp is in the high bits, sorting IDs sorts them by creation time (roughly, across workers). That makes them good primary keys: new rows go at the end of the index, and you can page through a feed with `WHERE id < :cursor`.

## L1 → L2 → L3: how the design grows

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | bit packing, sequence per millisecond | Shifts and ORs with `bigint`. Keep `lastTs` and `sequence`. |
| L2 | overflow, clock going backwards | Spin to the next millisecond on overflow. Refuse (or briefly wait) when the clock goes back. |
| L3 | parse, base62, custom epoch | Reverse the shifts with masks. Base62 with an ASCII-ordered alphabet so padded codes sort. |

### Why refuse when the clock goes backwards?

If the clock goes back from 1000 to 997 and you carry on, you'll issue IDs at 997, 998 and 999 again. You probably issued IDs in those milliseconds before, with sequences starting from 0, so duplicates are very likely. Duplicates in primary keys are much worse than a few failed requests. So either throw (and let the caller retry or fail over to another worker) or, for a small drift, wait until the clock passes the last timestamp you used. Waiting a few milliseconds is invisible to users. Waiting seconds is not, which is why `maxWaitMs` exists.

### Why a busy wait on overflow?

The wait is always under a millisecond, so sleeping (which has at least millisecond granularity and gives up the CPU) would be slower. If your service really needs more than 4,096 IDs per millisecond per worker, give it more worker ids.

### Why inject the clock?

Overflow and backwards jumps are almost impossible to trigger with a real clock in a test. With `now` injected, the test can say "the clock reports T0, then T0 − 3" and check the exact result.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
nextId(): bigint {
  let ts = this.now();
  if (ts < this.lastTs) {
    const drift = this.lastTs - ts;
    if (this.onBackwards === 'throw' || drift > this.maxWaitMs) throw new ClockMovedBackwardsError(drift);
    while (ts < this.lastTs) ts = this.now();             // small drift: wait it out
  }
  if (ts === this.lastTs) {
    this.sequence++;
    if (this.sequence > MAX_SEQUENCE) {                   // 4096 used this ms
      while (ts <= this.lastTs) ts = this.now();
      this.sequence = 0;
    }
  } else {
    this.sequence = 0;
  }
  const offset = ts - this.epoch;
  if (offset < 0) throw new RangeError('clock is before the epoch');
  this.lastTs = ts;
  return (BigInt(offset) << 22n) | (BigInt(this.workerId) << 12n) | BigInt(this.sequence);
}

export function parseId(id: bigint, epoch = DEFAULT_EPOCH): IdParts {
  return {
    timestamp: Number(id >> 22n) + epoch,
    workerId: Number((id >> 12n) & 1023n),
    sequence: Number(id & 4095n),
  };
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `nextId` | O(1) | Plus at most about 1 ms of spinning on overflow, or `maxWaitMs` in wait mode. |
| `parse` | O(1) | |
| `toBase62`, `fromBase62` | O(length) | 11 characters at most for 63 bits. |
| Space | O(1) | Two numbers of state. |

## Common mistakes

1. **Using `number` instead of `bigint`.** Real timestamps shifted left by 22 bits go past 2⁵³, where `number` loses precision. Also, `<<` on numbers works on 32 bits only.
2. **Not resetting the sequence** when the millisecond changes, so the sequence overflows after 4,096 IDs in total instead of per millisecond.
3. **Wrapping the sequence back to 0 in the same millisecond** instead of waiting, which creates duplicates.
4. **Ignoring the clock going backwards.**
5. **Updating `lastTs` before the checks**, so a failed call (for example a throw) changes the state.
6. **Using the Unix epoch.** That wastes over 50 years of the 41-bit range.
7. **Assigning worker ids by hand or randomly.** Two servers with the same worker id silently create duplicate IDs. Worker ids need to be leased from something like ZooKeeper, etcd or a database table, or derived from something unique, like a Kubernetes StatefulSet pod number.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| packs the parts into the right bits | The layout, checked by unpacking with shifts. |
| sequence increments, then resets | Mistake 2. |
| 5,000 ids unique and increasing | Monotonic output across millisecond changes. |
| two workers never collide | The worker bits separate generators. |
| rejects bad worker ids | 10-bit range. |
| waits for the next millisecond after 4,096 | Mistake 3. A clock that moves forward only once "armed" proves the generator asked again. |
| throws on a backwards clock, with the drift | Mistake 4. |
| 'wait' mode waits out a small jump | The id continues the sequence in the same millisecond. |
| 'wait' mode throws on a big jump | Waiting has a limit. |
| parse returns the parts | Round trip. |
| custom epoch | The stored offset changes, the parsed time doesn't. |
| base62 round-trips and rejects bad input | Including 0 and the largest 63-bit value. |
| padded codes sort like the ids | Why the alphabet order matters. |

## How to test

```bash
cd practice/sde
npm test -- 009
npx vitest 009                  # watch mode
npx vitest run 009 -t "L2"      # one level
npm run test:solution -- 009
```

## Follow-up questions to expect

- **"Snowflake, UUIDv4, UUIDv7 or a database sequence?"** A database sequence is simple and compact but needs a central database. UUIDv4 needs no coordination but is 128 bits and random, which hurts B-tree indexes. UUIDv7 (standardised in RFC 9562) puts a millisecond timestamp first, so it's time-sortable like Snowflake, needs no worker ids, but is 128 bits. Snowflake is 64 bits and sortable, but needs worker id management.
- **"How do you hand out worker ids safely?"** Lease them: on startup a server claims a free id in etcd or ZooKeeper with a TTL and renews it while it runs. If it dies, the lease expires and the id can be reused, but only after its last timestamp is in the past. Some systems instead derive the id from the pod ordinal or from a database row.
- **"Can someone guess our IDs?"** Yes. They reveal creation time and roughly how many IDs you make. If that matters (order numbers that reveal your sales volume, for example), don't expose raw IDs publicly. Use a separate random public ID, or encrypt the ID with a small block cipher before showing it.
- **"JavaScript clients and 64-bit IDs?"** JSON numbers above 2⁵³ lose precision in JavaScript. Twitter's API returns both `id` and `id_str` for this reason. Send IDs as strings in JSON.
- **"How do Instagram and Discord do it?"** Instagram has described generating IDs inside Postgres with a PL/pgSQL function: timestamp, logical shard id and a per-shard sequence. Discord uses Snowflakes with its own epoch (2015). The layout is the same idea with different bit splits.
