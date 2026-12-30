# 030 · Skip list: Solution and analysis

## Why interviewers ask this

- **It powers real systems.** Redis sorted sets (`ZADD`, `ZRANK`, `ZRANGE`, the classic leaderboard) use a skip list plus a hash map. LevelDB and RocksDB use a skip list for the memtable (question 028). Java has `ConcurrentSkipListMap`. "How does `ZRANK` run in O(log n)?" is a good senior question, and L3 is the answer.
- **It's an ordered map you can write from scratch in an interview.** A red-black tree is too long to write correctly in 45 minutes. A skip list gives the same expected complexity with simple pointer code.
- **It tests careful pointer work and testing discipline.** The bugs are off-by-one errors in levels and spans. Interviewers like candidates who test against a simple model (a `Map` or a sorted array) with a seeded random source.

**At SDE-2 level, they expect you to:** implement L1 and L2 cleanly in about 30 minutes, explain why the expected cost is O(log n), and describe how spans give rank queries, even if you need hints to get every span update right.

## The key idea

A sorted linked list at level 0, plus higher levels that skip over nodes. Each node gets a random height: about half the nodes reach level 2, a quarter reach level 3, and so on.

```
 L3  head ─────────────────────────────► 50 ──────────────────► null
 L2  head ─────────► 20 ───────────────► 50 ─────────► 80 ────► null
 L1  head ──► 10 ──► 20 ──► 30 ──► 40 ──► 50 ──► 60 ──► 80 ──► 90 ──► null

 search 60: start at the top of head
   L3: 50 < 60 → move to 50; next is null → go down
   L2: next 80 > 60 → go down
   L1: next 60 → found
```

At each level you move right while the next key is smaller than the target, then drop down. On average you take about `1/p` steps per level and there are about `log(1/p) n` levels, so search, insert and delete are **O(log n) expected**.

**Insert** is a search that remembers, for every level, the last node visited (`update[i]`). Pick a random height `h` for the new node and splice it in after `update[0..h-1]`. **Delete** is the same search, then unlink the node from each level where `update[i].next[i]` is that node.

### Spans: how `rank` and `at` become O(log n)

Store, next to each forward pointer, how many level-0 steps it skips:

```
            span 2               span 3
 L2  head ─────────► 20 ─────────────────► 50
 L1  head ─► 10 ─► 20 ─► 30 ─► 40 ─► 50
           1     1     1     1     1
```

- **rank(key):** search as usual, and add up the spans of every pointer you follow. The total is the number of nodes before the target.
- **at(index):** move right while `traversed + span <= index + 1`, otherwise drop down. When `traversed` equals `index + 1`, you're on the node.

Keeping spans right is the tricky part:

- **On insert,** for each level `i` below the new node's height, the old pointer from `update[i]` is split in two. `rank[i]` (the position of `update[i]`) tells you where: the left part is `rank[0] - rank[i] + 1`, the right part is the old span minus `rank[0] - rank[i]`. For levels above the new node's height, the pointer now jumps over one more node, so add 1.
- **On delete,** for levels where `update[i]` points at the deleted node, merge the two spans and subtract 1. Elsewhere, just subtract 1.

This is the same scheme Redis uses in `t_zset.c`.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | set, get, delete | Head node with `maxLevel` pointers. Random height from the injected `random`. Shrink `level` when the top levels become empty. |
| L2 | iteration, range | Level 0 is a plain sorted linked list. `range` searches for `from` in O(log n), then walks forward. |
| L3 | rank, at | A `span[]` next to `next[]`. `set` tracks the position of each `update[i]` to split spans. |

### Why inject `random`?

A skip list's shape depends on random numbers. With `Math.random`, a failing test might not fail again, and you can't debug it. A seeded generator gives the same towers every run. The tests also force the two extremes (never promote, always promote) to prove correctness doesn't depend on luck, only speed does.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
set(key: K, value: V): void {
  const update = new Array<Node<K, V>>(this.maxLevel);
  const rank = new Array<number>(this.maxLevel).fill(0);
  let x = this.head;
  for (let i = this.level - 1; i >= 0; i--) {
    rank[i] = i === this.level - 1 ? 0 : rank[i + 1]!;
    while (x.next[i] && this.cmp(x.next[i]!.key, key) < 0) { rank[i]! += x.span[i]!; x = x.next[i]!; }
    update[i] = x;
  }
  if (x.next[0] && this.cmp(x.next[0].key, key) === 0) { x.next[0].value = value; return; }

  const lvl = this.randomLevel();
  if (lvl > this.level) {
    for (let i = this.level; i < lvl; i++) { rank[i] = 0; update[i] = this.head; this.head.span[i] = this.count; }
    this.level = lvl;
  }
  const node = { key, value, next: new Array(lvl).fill(null), span: new Array(lvl).fill(0) };
  for (let i = 0; i < lvl; i++) {
    const prev = update[i]!;
    node.next[i] = prev.next[i]; prev.next[i] = node;
    node.span[i] = prev.span[i]! - (rank[0]! - rank[i]!);
    prev.span[i] = rank[0]! - rank[i]! + 1;
  }
  for (let i = lvl; i < this.level; i++) update[i]!.span[i]!++;
  this.count++;
}

at(index: number): [K, V] | undefined {
  if (!Number.isInteger(index) || index < 0 || index >= this.count) return undefined;
  const target = index + 1;                       // head is position 0
  let traversed = 0, x = this.head;
  for (let i = this.level - 1; i >= 0; i--) {
    while (x.next[i] && traversed + x.span[i]! <= target) { traversed += x.span[i]!; x = x.next[i]!; }
    if (traversed === target) return [x.key, x.value];
  }
  return undefined;
}
```

## Complexity

| Operation | Time (expected) | Worst case |
| --- | --- | --- |
| `get`, `has`, `set`, `delete` | O(log n) | O(n) with very bad luck, as the "never promote" test shows. |
| `rank`, `at` | O(log n) | O(n) |
| `range` | O(log n + output size) | |
| iteration | O(n) | |
| Space | O(n) expected: about `1/(1-p)` pointers per node, so 2 at `p = 0.5` | |

## Common mistakes

1. **Using `Math.random` directly** instead of the injected source. Tests become non-deterministic.
2. **Not handling a new node taller than the current list.** The extra levels need `update[i] = head`, and the head's span on those levels must be set before splitting.
3. **Forgetting to bump spans on levels above the new node.** Ranks are then off by one for keys after the insert.
4. **Comparing with `===` instead of `compare(...) === 0`.** Custom comparators (case-insensitive keys) break.
5. **Not lowering `level` after deletes.** Still correct, but every search starts from empty top levels.
6. **Walking level 0 for `at`.** Correct, but O(n). The span technique is the point of L3.
7. **`range` that starts from the head** instead of searching for `from` first.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| store, find, overwrite | Overwrite doesn't grow `size`. |
| delete true/false | Unlinking on every level. |
| matches a Map over random operations | A model-based test: thousands of mixed operations checked against a trusted structure. |
| never / always promote | Correctness doesn't depend on tower heights (mistake 2 shows up with "always"). |
| custom comparator | Mistake 4. |
| 50k operations quickly | Expected O(log n), not a plain linked list. |
| invalid options | Validation of `p` and `maxLevel`. |
| iteration in order, range bounds | `[from, to)`, missing bounds, empty and reversed ranges. |
| rank for present and missing keys | Spans summed correctly along the search path. |
| at with bad indexes | Bounds checking. |
| rank and at against a sorted array | Spans stay right through random inserts and deletes (mistakes 2 and 3). |
| 30k `at` and `rank` quickly | Mistake 6. |

## How to test

```bash
cd practice/sde
npm test -- 030
npx vitest 030                  # watch mode
npx vitest run 030 -t "L2"      # one level
npm run test:solution -- 030
```

## Follow-up questions to expect

- **"Build a game leaderboard with `ZADD`, `ZRANK`, top-k."** Keep a hash map from player to score, plus a skip list ordered by `(score desc, playerId)`. Updating a score is delete plus insert. `ZRANK` is `rank`. Top-k is the first k nodes. Pages are `at(offset)` and then walk. That's exactly Redis's sorted set design.
- **"Skip list vs. balanced BST vs. B-tree?"** Same expected O(log n) as a BST, much simpler code, no rotations, and easy lock-free concurrent versions (`ConcurrentSkipListMap`). B-trees win on disk and for CPU cache use, because each node holds many keys.
- **"Why does Redis use p = 0.25?"** Fewer pointers per node (about 1.33 instead of 2) saves memory, with slightly more steps per level. It's a memory vs. speed trade-off.
- **"How would you make it thread-safe?"** One lock around everything is simple but serialises all access. Lock-free skip lists use compare-and-swap on the `next` pointers, inserting bottom-up and marking nodes before deleting. That's why concurrent memtables in RocksDB and Java's concurrent sorted map are skip lists.
- **"What about duplicate keys, like equal scores?"** Make the key unique by adding a tie-breaker (score, then id), as Redis does with the member name. Then rank and range stay well defined.
