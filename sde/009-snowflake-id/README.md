# 009 · Distributed ID generator (Snowflake)

**Topic:** distributed systems, bit manipulation, clocks · **Asked at:** system design and backend rounds (Twitter/X, Discord, Instagram, Uber, Flipkart, Zomato), usually as "generate unique IDs across many servers without a central database"

Build a generator for 64-bit IDs that are unique across up to 1,024 machines, roughly sorted by time, and created without any coordination between machines. This is the design Twitter published as "Snowflake". Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 009                # your code
npm run test:solution -- 009   # the reference solution
```

---

## L1 · Pack timestamp, worker and sequence into 64 bits

```
 bit 63   62 ................ 22   21 ......... 12   11 ......... 0
 [ 0 ][ 41 bits: ms since epoch ][ 10 bits: worker ][ 12 bits: seq ]
```

```ts
const gen = new Snowflake({ workerId: 5 });
gen.nextId(); // a bigint, unique and larger than every id this generator issued before
```

- `new Snowflake({ workerId, now? })`. `workerId` must be an integer from 0 to 1023 (`MAX_WORKER_ID`), or the constructor throws a `RangeError`. `now` defaults to `Date.now`.
- The timestamp part is `now() - DEFAULT_EPOCH` (`DEFAULT_EPOCH` is 2024-01-01T00:00:00Z in ms, exported).
- `nextId()` returns a `bigint`: `(timestamp << 22n) | (workerId << 12n) | sequence`.
- The sequence starts at 0 in each new millisecond and goes up by 1 for each id in the same millisecond.
- Ids from one generator must be **strictly increasing**.
- If `now()` is before the epoch, `nextId()` throws a `RangeError`.

## L2 · Sequence overflow and a clock that goes backwards

- **Overflow:** the sequence has 12 bits, so at most 4,096 ids per millisecond. When the 4,097th is requested in the same millisecond, keep calling `now()` until it returns a later millisecond, then use sequence 0. (This is a busy wait, which is what Snowflake does. It lasts less than a millisecond.)
- **Clock moved backwards** (for example after an NTP correction, which syncs the machine's clock with a time server): if `now()` is earlier than the timestamp of the last id issued:
  - by default (`onClockBackwards: 'throw'`), throw a `ClockMovedBackwardsError` (exported) whose `driftMs` is how far back the clock went.
  - with `onClockBackwards: 'wait'`, if the drift is at most `maxWaitMs` (default 10), keep calling `now()` until it reaches the last timestamp again, then carry on (continuing the sequence if it's the same millisecond). If the drift is larger than `maxWaitMs`, throw `ClockMovedBackwardsError` anyway.
- Ids must never repeat and never go down, in any of these cases.

## L3 · Parsing, base62 and a custom epoch

- Optional `epoch` (unix ms) in the constructor replaces `DEFAULT_EPOCH`.
- `gen.parse(id)` and the exported `parseId(id, epoch = DEFAULT_EPOCH)` return `{ timestamp, workerId, sequence }`, where `timestamp` is the original unix ms (the stored value plus the epoch).
- `toBase62(n: bigint): string` and `fromBase62(s: string): bigint` with the alphabet `0-9`, then `A-Z`, then `a-z` (so `61n` is `'z'` and `62n` is `'10'`). `0n` encodes as `'0'`. Negative input, an empty string or a character outside the alphabet throws a `RangeError`.
- Because that alphabet is in ASCII order, codes padded to the same length (11 characters is enough for 63 bits) sort in the same order as the ids.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
