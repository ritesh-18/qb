# 001 · LRU Cache: Solution and analysis

## Why interviewers ask this

- **It checks whether you know your data structures, not just their names.** Nearly everyone says "hash map". The interview is about the second part: how you make "move to front" and "remove oldest" O(1). That needs a **doubly linked list** alongside the map.
- **It's a real backend problem.** Every service caches: database rows, sessions, rendered pages, LLM responses. Interviewers like to follow on with "now add expiry", "who gets told when something is evicted?" and "how would you share this between 10 servers?"
- **It's a good test of code quality.** The algorithm is short, so what stands out is how cleanly you handle edge cases: capacity 1, updating an existing key, expired entries.

**At SDE-2 level, they expect you to:** get L1 working and bug-free in about 15 minutes, discuss L2 and L3 as natural extensions, and talk sensibly about running it in production (memory limits, concurrency, Redis).

## The key idea

```
 Map: key ──► node        (finds any node in O(1))

 head (most recent)                            tail (least recent)
   [c] ⇄ [a] ⇄ [d] ⇄ [b]
```

- **get:** look up the node in the map, unlink it, and put it at the head. O(1).
- **put (new key):** create a node at the head and add it to the map. If over capacity, remove the **tail**. O(1).
- **put (existing key):** update the value and move it to the head.

The list must be **doubly** linked, because removing a node from the middle needs its `prev` pointer.

### Shortcut that's worth mentioning

A JavaScript `Map` keeps keys in insertion order. So you can "touch" a key with `map.delete(k); map.set(k, v)`, and the oldest key is `map.keys().next().value`. That gives an LRU cache in about 15 lines with O(1) operations.

Say this in the interview: it shows you know the language. But also say that the interviewer probably wants the linked list, because it's language-independent and gives you more control (for L3's ordered `keys()`, and in other languages). Then write whichever they ask for.

## L1 → L2 → L3: how the design grows

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | get, put, eviction | Map plus a doubly linked list. Both operations O(1). |
| L2 | TTL, `has`, `delete` | Store `expiresAt` on each node. **Lazy expiry:** check when an entry is accessed, plus a sweep when we're full or asked for `size`. Use an **injected clock** so tests are deterministic. |
| L3 | `onEvict`, `stats`, `peek`, `keys` | One `remove(node, reason)` function, so every way of leaving the cache goes through one place that fires the callback. Only `get` counts hits and misses. |

### Why lazy expiry, not a timer per entry?

A `setTimeout` per entry means thousands of timers, keeps the process alive, and makes testing hard. Checking on access is free, and an expired entry is invisible to callers anyway. The trade-off is that dead entries use memory until something touches them, which is why the solution also sweeps when the cache is full. Redis uses a mix of both: lazy checks on access plus a periodic random sample.

> **Trade-off to mention:** `purgeExpired()` is O(n). The solution calls it from `size`, `keys()`, and when a `put` overflows. To keep plain LRU use O(1), it counts how many entries have a TTL and skips the sweep when that count is zero. Without that check, a full cache would scan every entry on every `put`, which the 200k-operation test catches. That's fine for an interview. In production you'd keep a min-heap ordered by `expiresAt`, or sample a few entries like Redis does, so each sweep is cheap.

### Why inject `now`?

Tests mustn't depend on the real clock. They'd be slow (actually waiting 100 ms) and flaky. Passing `now: () => number` is a small form of dependency injection. Interviewers notice when you do it without being asked. (Vitest's `vi.useFakeTimers()` is the other option.)

## Full solution

See [`solution/index.ts`](./solution/index.ts). The important parts are below.

```ts
interface Node<K, V> { key: K; value: V; expiresAt: number; prev: Node<K, V> | null; next: Node<K, V> | null }

get(key: K): V | undefined {
  const node = this.liveNode(key);        // also drops it if it has expired
  if (!node) { this.misses++; return undefined; }
  this.hits++;
  this.moveToHead(node);
  return node.value;
}

put(key: K, value: V, opts?: { ttlMs?: number }): void {
  const ttl = opts?.ttlMs ?? this.ttlMs;
  const expiresAt = ttl === undefined ? Infinity : this.now() + ttl;
  const existing = this.map.get(key);
  if (existing) {                          // overwriting is not an eviction
    existing.value = value; existing.expiresAt = expiresAt; this.moveToHead(existing); return;
  }
  const node = { key, value, expiresAt, prev: null, next: null };
  this.map.set(key, node); this.addToHead(node);
  if (this.map.size > this.capacity) {
    this.purgeExpired();                   // drop dead entries before live ones
    if (this.map.size > this.capacity && this.tail) { this.evictions++; this.remove(this.tail, 'capacity'); }
  }
}

private unlink(node: Node<K, V>): void {
  if (node.prev) node.prev.next = node.next; else this.head = node.next;
  if (node.next) node.next.prev = node.prev; else this.tail = node.prev;
  node.prev = node.next = null;
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `get`, `put`, `has`, `delete`, `peek` | O(1) | A `put` that overflows also does an O(n) sweep (see the trade-off above). |
| `size`, `keys()` | O(n) | Because they purge expired entries. |
| Space | O(capacity) | Plus expired entries waiting to be cleaned up. |

## Common mistakes

1. **Using an array to track order.** `indexOf` and `splice` are O(n). The interviewer will ask what happens with a million entries.
2. **A singly linked list.** You can't unlink from the middle in O(1) without `prev`.
3. **Forgetting to update recency on `put` of an existing key.**
4. **Evicting before inserting when the key already exists.** Updating a key in a full cache must not evict anything.
5. **Forgetting to delete the evicted key from the map.** That leaks memory and causes wrong `get` results.
6. **Head and tail bugs** when the list has one element. Test with capacity 1.
7. **Counting `peek` or `has` as hits**, or letting them change the order.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| evicts the least recently used key | The core behaviour. `get('a')` must protect `a`. |
| updating a key refreshes recency | Catches mistakes 3 and 4. |
| capacity 1 | Head and tail edge cases (mistake 6). |
| 200k operations finish quickly | A rough performance check: an O(n) solution would be far too slow. |
| TTL tests with a fake clock | Deterministic time. Checks the boundary (`expiresAt <= now` means expired). |
| `has()` does not change recency | Read-only methods must not have side effects. |
| `onEvict` reasons | All exit paths go through one function, and overwriting doesn't count. |
| prefers evicting expired entries | A realistic detail: never drop live data while dead data is still taking up space. |

## How to test it

```bash
cd practice/sde
npm test -- 001                 # run your code in src/
npx vitest 001                  # watch mode: re-runs as you save
npm run test:solution -- 001    # check the reference solution passes
```

Work level by level: get the `L1` block passing, then `L2`, then `L3`. To run one level only:

```bash
npx vitest run 001 -t "L1"
```

## Follow-up questions to expect, with short answers

- **"Make it thread-safe."** JavaScript runs one thread, so there are no data races inside one process. In Java or Go you'd lock around each operation, or shard into N caches with one lock each to reduce contention. Across Node *workers* you'd need shared memory or an external cache.
- **"10 servers need the same cache."** Use Redis with `maxmemory-policy allkeys-lru`. Or keep a small local LRU per server for hot keys (an L1 cache) with Redis behind it (L2), and think about how you invalidate stale entries.
- **"Size limit in bytes, not count."** Give each entry a `weight` and track the total. Evict from the tail until the total is under the limit.
- **"LRU is wrong for my traffic."** A one-time scan of many keys can flush out all your hot entries. Mention **LFU**, **2Q**, **ARC** or **W-TinyLFU** (used by the Caffeine library). See question 002.
- **"Cache stampede."** When a hot key expires, a thousand requests all miss and hit the database together. Fix it with request coalescing (one fetch, everyone else awaits the same promise), slightly random TTLs, or refreshing in the background before expiry.
