# 036 · Time-Based Key-Value Store: Solution and analysis

## Why interviewers ask this

- **It's binary search inside a design question.** You have to choose a data structure (a map of keys to sorted version lists), notice that timestamps arrive in order so the lists stay sorted for free, and then use the right flavour of binary search ("last version at or before t").
- **It models real systems.** Multi-version storage is everywhere: Postgres keeps old row versions for MVCC (multi-version concurrency control, so readers see a consistent snapshot), Bigtable and HBase store several timestamped versions per cell, feature stores answer "what was this user's feature value at training time?", and config systems answer "what was this flag set to when the incident started?"
- **The follow-ups are about production reality.** Events arrive late, the same write is retried, and people want history ranges. How you handle those shows SDE-2 judgment.

**At SDE-2 level, they expect you to:** design L1 and L2 quickly (map plus sorted arrays plus upper-bound search), explain why `set` is O(1), and then discuss late writes and their cost honestly.

## The key idea

Keep a `Map<key, Version[]>`. Because timestamps in L1 and L2 only grow, appending keeps each array sorted. A `get(key, t)` is then "the last element with timestamp `<= t`", which is one binary search: find the **first** index with timestamp `> t` (the upper bound) and step back one.

```
 versions of 'foo':   ts:  1     4     9    15
                         bar  bar2  bar3  bar4

 get('foo', 10):  first ts > 10 is index 3 (ts 15) → answer is index 2 → 'bar3'
 get('foo', 0):   first ts > 0  is index 0         → index -1 → ''
```

## How to recognise this pattern

- "Value at time t", "as of", "the latest version before", "floor" or "predecessor" lookups.
- Data arrives in sorted order (by time, by ID), so you can append instead of sort.
- Many reads per write, so making reads O(log n) matters more than anything else.

Other problems that use it: "Snapshot Array" (versions per index, binary search on snapshot ID), "Online Election" (who was leading at time t), and question 038 (first and last position, which uses the same lower and upper bounds).

## Approaches

**1. Store every write in a list and scan: `get` O(n).** Simple, too slow for hot keys.

**2. Map of key → (timestamp → value) and search downwards from t:** only works if timestamps are small and dense. With timestamps up to 10^9 this is hopeless.

**3. Map of key → sorted array, binary search: `set` O(1) amortised, `get` O(log n).** The expected answer.

**4. Map of key → balanced tree (Java's `TreeMap.floorEntry`, C++'s `std::map::upper_bound`).** O(log n) for both operations, and handles out-of-order writes well. JavaScript has no built-in sorted tree, which is why we use arrays plus binary search.

In an interview: "Writes come in time order, so per key I can append to an array and it stays sorted. Then `get` is a binary search for the last timestamp `<= t`. In Java I'd use a `TreeMap` per key and call `floorEntry`."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `set` and `get` | `Map<string, Version[]>`, append on `set`. |
| L2 | `get` in O(log n) | Upper-bound binary search, minus one. |
| L3 | Late writes, overwrites, `history` | Fast path: append when the timestamp is newer than the last. Otherwise binary search the slot and either overwrite or `splice` in. `history` uses lower bound of `from` and upper bound of `to`. |

### The cost of late writes

A late write lands in the middle of the array, and `splice` shifts everything after it: O(n) for that key. That's acceptable when late writes are rare (the normal case for clock-ordered events), and the solution keeps in-order writes O(1) with the fast path. If late writes were common you'd switch to a balanced tree or skip list per key, giving O(log n) for every write. Redis sorted sets use a skip list for exactly this reason.

### Why `history` copies the versions

Returning internal objects lets the caller change stored history by accident (`result[0].value = 'oops'`). Copying costs O(k), which we pay anyway to build the result. This is the kind of detail interviewers notice in a design question.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function upperBound(versions: Version[], t: number): number {   // first index with timestamp > t
  let lo = 0, hi = versions.length;
  while (lo < hi) {
    const mid = lo + ((hi - lo) >> 1);
    if (versions[mid]!.timestamp <= t) lo = mid + 1; else hi = mid;
  }
  return lo;
}

set(key: string, value: string, timestamp: number): void {
  const versions = this.data.get(key) ?? this.data.set(key, []).get(key)!;
  const last = versions[versions.length - 1];
  if (!last || last.timestamp < timestamp) { versions.push({ timestamp, value }); return; }
  const i = lowerBound(versions, timestamp);
  if (versions[i]?.timestamp === timestamp) versions[i] = { timestamp, value };
  else versions.splice(i, 0, { timestamp, value });
}

get(key: string, timestamp: number): string {
  const versions = this.data.get(key);
  if (!versions) return '';
  const i = upperBound(versions, timestamp) - 1;
  return i >= 0 ? versions[i]!.value : '';
}

history(key: string, from: number, to: number): Version[] {
  if (from > to) throw new RangeError('from must be <= to');
  const versions = this.data.get(key) ?? [];
  return versions.slice(lowerBound(versions, from), upperBound(versions, to)).map((v) => ({ ...v }));
}
```

## Complexity

n is the number of versions of the key involved.

| Operation | Time | Notes |
| --- | --- | --- |
| `set` (in order) | O(1) amortised | Array append. |
| `set` (late or overwrite) | O(log n) to find, O(n) to insert | Overwrite in place is O(log n). |
| `get` | O(log n) | |
| `history` | O(log n + k) | k = versions returned. |
| Space | O(total versions) | |

## Common mistakes

1. **Searching for an exact timestamp match.** `get('foo', 3)` must return the version from time 1. You want the floor, not equality.
2. **Off by one with the bound.** Using the lower bound (first `>= t`) and stepping back skips a version whose timestamp equals `t` exactly.
3. **Returning `undefined` or `null`** instead of `''` when nothing exists. The API says empty string.
4. **Sorting the array on every `set`.** O(n log n) per write, when the data is already sorted.
5. **Treating `''` as "missing" when it's a stored value.** A key can legitimately be set to an empty string. The tests store one.
6. **In L3, appending late writes to the end,** which breaks the sorted order and every later binary search.
7. **In L3, inserting a duplicate timestamp** instead of overwriting, so the same time has two values and results depend on the search order.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| latest value at or before t | The core floor behaviour, including an exact match. |
| before the first version, unknown key | Both return `''`. |
| keys are independent | One map per key, not a shared list. |
| empty-string values and large timestamps | `''` is a real value, and timestamps up to 10^9. |
| random in-order workloads vs brute force | Many mixed operations compared with a scanning store. |
| 100,000 gets on 100,000 versions | Proves `get` is O(log n). |
| gets between versions | The upper-bound arithmetic at exact and in-between times. |
| 100,000 in-order sets | Proves `set` appends instead of sorting or inserting. |
| many keys | A realistic shape: lots of keys, few versions each. |
| late writes | L3: inserting in the middle keeps `get` correct. |
| same timestamp overwrites | No duplicate versions. |
| `history` ranges | Inclusive ends, empty ranges, missing keys. |
| reversed range | `RangeError`. |
| random out-of-order workloads vs brute force | `set`, `get` and `history` mixed together. |

## How to test

```bash
cd practice/dsa
npm test -- 036
npx vitest 036                  # watch mode
npx vitest run 036 -t "L2"      # one level
npm run test:solution -- 036
```

## Follow-up questions to expect

- **"Memory grows forever. What do you do?"** Add a retention policy: keep the last N versions or the last D days per key, and compact older ones. Bigtable does this with "max versions" and TTL settings per column family. With a sorted array, dropping the oldest versions is a cheap prefix cut.
- **"Make it safe for concurrent use."** In Node a single process has no data races. In Java or Go, use a concurrent map and a per-key lock, or a per-key copy-on-write array so readers never block. Readers seeing a slightly older version is usually acceptable.
- **"How would this work across many machines?"** Shard by key (consistent hashing), so all versions of a key live together and `get` stays local. Late writes then need agreed timestamps: either a single clock source, hybrid logical clocks (as CockroachDB uses), or last-writer-wins with a tie-breaker.
- **"What if two writes have the same timestamp from different clients?"** Decide the rule explicitly: last arrival wins (as here), or keep both and break ties by client ID. Silent nondeterminism is the bug to avoid.
- **"How would you persist this?"** Append-only log per key or per shard, plus periodic snapshots. Because versions arrive mostly in time order, a log-structured store (LSM tree, as in RocksDB or Cassandra) fits naturally.
