# 008 · Consistent hashing ring: Solution and analysis

## Why interviewers ask this

- **It's the foundation of most distributed-storage designs.** Amazon's Dynamo paper, Apache Cassandra, Riak, memcached client libraries and many load balancers use consistent hashing (or a close variant). If you're asked to design a distributed cache or key-value store, you'll be expected to bring it up.
- **It tests whether you understand *why*, not just *what*.** The question to answer is: "what happens to the keys when a server is added or removed?" Being able to explain that `% N` moves almost everything, and the ring moves about 1/N, is the core of the interview.
- **The details show experience:** virtual nodes for even load, replicas on distinct physical machines, and a good hash function.

**At SDE-2 level, they expect you to:** draw the ring and explain it clearly, code L1 with binary search, add virtual nodes without prompting when asked about uneven load, and discuss replication and rebalancing.

## The key idea

### Why `hash(key) % N` fails

With 4 servers, key `k` goes to `hash(k) % 4`. Add a fifth server and it goes to `hash(k) % 5`. For most keys these give different answers, so about 80% of the keys move. For a cache, that means a sudden flood of misses straight to the database.

### The ring

Put the hash space (0 to 2³² − 1) on a circle. Put each server on the circle at `hash(serverId)`. A key belongs to the first server found going clockwise from `hash(key)`.

```
                 0
           C ●        ● A
       k3 ×              × k1      k1 -> A (first point clockwise)
                                   k2 -> B
       ●                  ●        k3 -> A (wraps past the top)
       D                  B
              × k2
```

Add server E between A and B: only the keys between A and E move, and they move to E. Remove B: only B's keys move, to the next server. On average, adding or removing one of N servers moves about 1/N of the keys.

### Virtual nodes

With one point per server, the arcs between points have random lengths, and one server can easily own twice the share of another. Give each server many points (`A#0`, `A#1`, ... `A#199`). Each server now owns many small arcs, and the total evens out. The test measurements for this solution, with 4 nodes and 30,000 keys: with 1 point per node, the busiest node had about 25 times the keys of the quietest. With 200 points per node, every node was within 10% of the average.

Virtual nodes also help when a server fails: its many small arcs go to many different neighbours, instead of the whole load landing on one.

## L1 → L2 → L3: how the design grows

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | ring, `getNode`, add and remove | A sorted array of `{ hash, node }` points, binary search for the first `>=`, wrap to index 0. |
| L2 | virtual nodes, `distribution` | `virtualNodes` points per node, named `id#i`. Removal filters out all of them. |
| L3 | `getNodes(key, n)`, `assign`, `movedKeys` | Keep walking clockwise, skipping physical nodes already chosen. Compare assignments to measure rebalancing. |

### Why sort on add, rather than insert in place?

Adding a node is rare compared with lookups, so sorting the array (O(P log P), where P is the number of points) is simple and fine. Lookups, which happen on every request, are O(log P). In a language with a sorted tree map (Java's `TreeMap.ceilingEntry`) you'd use that instead.

### Why replicas must be distinct physical nodes

With virtual nodes, the next two points clockwise may belong to the same server. Storing three "replicas" on one machine protects nothing. Cassandra goes further and makes sure replicas land in different racks or availability zones.

### Why the hash function matters

Node labels like `node-a#1` and `node-a#2` differ in one character. A weak hash maps them close together, which clumps a node's virtual nodes and ruins the evenness. FNV-1a is fast but mixes short similar strings poorly. The fmix32 finaliser spreads them out. In production people use MurmurHash3, xxHash or MD5 (for spread, not security).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
addNode(id: string): boolean {
  if (id === '') throw new RangeError('node id must not be empty');
  if (this.members.has(id)) return false;
  this.members.add(id);
  for (let i = 0; i < this.vnodes; i++) this.points.push({ hash: this.hash(`${id}#${i}`), node: id });
  this.points.sort((a, b) => a.hash - b.hash || (a.node < b.node ? -1 : a.node > b.node ? 1 : 0));
  return true;
}

getNode(key: string): string | undefined {
  if (this.points.length === 0) return undefined;
  return this.points[this.firstIndexAtOrAfter(this.hash(key))]!.node;
}

getNodes(key: string, n: number): string[] {
  const want = Math.min(n, this.members.size);
  const out: string[] = [];
  if (want === 0) return out;
  const start = this.firstIndexAtOrAfter(this.hash(key));
  for (let i = 0; out.length < want; i++) {
    const node = this.points[(start + i) % this.points.length]!.node;
    if (!out.includes(node)) out.push(node);              // distinct physical nodes only
  }
  return out;
}

private firstIndexAtOrAfter(h: number): number {
  let lo = 0, hi = this.points.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (this.points[mid]!.hash < h) lo = mid + 1; else hi = mid;
  }
  return lo === this.points.length ? 0 : lo;              // wrap around
}
```

## Complexity

P = nodes × virtual nodes.

| Operation | Time | Notes |
| --- | --- | --- |
| `getNode` | O(log P) | Binary search. |
| `getNodes(key, n)` | O(log P + steps × n) | Usually only a few more steps than n. |
| `addNode` | O(P log P) | Re-sort. Rare. |
| `removeNode` | O(P) | Filter. Rare. |
| Space | O(P) | |

## Common mistakes

1. **Using `% N`** and calling it consistent hashing.
2. **A linear scan in `getNode`.** It works, but it's O(P) per request with thousands of points.
3. **Forgetting to wrap around** when the key's hash is larger than every point, which returns `undefined` or crashes.
4. **`>` instead of `>=` in the binary search**, so a key that lands exactly on a point goes to the next node.
5. **Replicas on the same physical node** because virtual nodes weren't skipped.
6. **Removing only one point of a node** when it has many virtual nodes.
7. **Non-deterministic order for equal hashes.** Two servers then disagree about who owns a key. Break ties by node id.
8. **Using JavaScript bit operations without `>>> 0`**, which gives negative numbers and breaks the sort order.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| hash32 is stable and unsigned | Mistake 8, and determinism across calls. |
| empty ring, single node | Edge cases. |
| first point clockwise, wraps around | A fake hash places points at 100 and 200. Checks mistakes 3 and 4 exactly. |
| removing a node only moves its keys | The defining property of consistent hashing. |
| distribution counts every key | Bookkeeping for L2. |
| many virtual nodes are more even than one | Why virtual nodes exist. |
| within 25% of the average | A concrete evenness target. |
| removing a node removes all its points | Mistake 6. |
| getNodes returns distinct nodes, owner first | Replication basics. |
| getNodes skips repeated physical nodes | Mistake 5, with a fake hash for an exact answer. |
| adding a node moves about 1/N of the keys, all to the new node | The rebalancing property, measured. |

## How to test

```bash
cd practice/sde
npm test -- 008
npx vitest 008                  # watch mode
npx vitest run 008 -t "L2"      # one level
npm run test:solution -- 008
```

## Follow-up questions to expect

- **"Servers have different sizes."** Give bigger servers more virtual nodes, in proportion to their capacity. A server with twice the memory gets twice the points.
- **"How do the keys actually move when a node is added?"** The ring only tells you the new owner. For a cache you can just let the moved keys miss and refill. For a database, the new node must copy its ranges from the old owners (streaming), keep serving from the old owners until the copy finishes, and then switch. Cassandra and DynamoDB do this in the background.
- **"Who keeps the ring, and how do clients agree on it?"** Either clients hold it (memcached client libraries such as ketama), or a coordination service (ZooKeeper, etcd) stores membership and everyone watches it, or nodes spread membership among themselves with a gossip protocol (Cassandra). Clients must agree on both the member list and the hash function.
- **"Are there alternatives?"** Rendezvous hashing (also called highest random weight): for each key, score every node with `hash(key + node)` and pick the highest. It needs no ring and gives even spread without virtual nodes, but it's O(N) per lookup. Jump consistent hash is O(1) memory and very even, but only supports adding or removing nodes at the end of a numbered list. Fixed slots, as in Redis Cluster's 16,384 hash slots, are another common design: keys map to slots, and slots are assigned to nodes explicitly.
- **"One key is extremely hot."** Consistent hashing spreads keys, not load. A single hot key still lands on one node. Fixes: replicate the hot key and read from any replica, add a random suffix to spread it over several keys (`counter#0` to `counter#9`) and sum them when reading, or cache it locally in each app server.
