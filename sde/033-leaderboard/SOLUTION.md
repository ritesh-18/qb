# 033 · Real-time leaderboard: Solution and analysis

## Why interviewers ask this

- **"Design a leaderboard" is one of the most common system design questions**, and the coding version checks whether you know which data structure makes `rank(player)` fast. A hash map gives you the score. It doesn't give you the rank.
- **It shows up everywhere:** fantasy sports and gaming apps, coding contest rankings, sales dashboards, "top creators this week". Most of them use a **Redis sorted set** (`ZADD`, `ZREVRANK`, `ZREVRANGE`), which is a skip list plus a hash map. Interviewers like it when you connect your code to that.
- **Ties and time windows are where real bugs live.** "Two players have 100 points: who is first?" and "Reset the weekly board on Monday" are product rules that you have to turn into precise code.

**At SDE-2 level, they expect you to:** reject "sort on every request" with a reason, name a structure that gives O(log n) rank (balanced BST with subtree sizes, skip list, or Redis sorted set), handle ties with a composite key, and design windows as separate boards instead of filtering events.

## The key idea

Rank needs an **ordered** structure that can also **count** what's in front of you.

```
Composite key: (score desc, reachedAt asc, seq asc)

          (40, t3)  size=5
          /       \
   (50, t1) s=2   (30, t2) s=2
       \               \
     (40, t1) s=1    (10, t4) s=1

rank of (30, t2) = everything before it + 1 = 3 + 1 = 4
```

Each node stores the size of its subtree. Walking down from the root to a node, add `size(left) + 1` every time you go right. That count is the number of players ahead of you. The same sizes let you find "the k-th player" in O(log n).

Updating a score is **delete the old record, insert the new one**. Because the key includes the score, you can't change it in place.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `addScore`, `top`, `rank`, `score` | `Map<player, record>` for lookups plus an ordered structure for ranking. |
| L2 | Tie breaking, `remove`, O(log n) | Composite key `(score, reachedAt, seq)`, so every record is unique and ranks are distinct. A **treap** with subtree sizes. |
| L3 | Day and week boards, `around` | One extra board per **current** window. Window key = `floor(t / DAY)` or Monday-aligned week. `around` = index of player ± n, read with `at(i)`. |

### Why a treap?

A treap is a binary search tree where every node also gets a random priority, and the tree is a heap on those priorities. That keeps it balanced on average with far less code than a red-black tree. With `split` and `merge`, insert and delete are each a few lines. A **skip list** (what Redis uses) is equally fine. In an interview, say which one you'd write and why; many interviewers accept "I'd use a sorted set in Redis" plus a clear explanation of the internals.

The solution uses a seeded xorshift generator for priorities so runs are reproducible.

### Why the `seq` tie breaker?

Two updates can happen in the same millisecond. Without a final tie breaker, two records compare equal, and a BST with duplicate keys makes delete ambiguous (which one do you remove?). A global counter makes every record unique.

### Windows as separate boards

You could store every scoring event and filter by time, but then `rank` means re-summing events. Instead, `addScore` writes to three boards: all-time, current day, current week. When the day changes, the old day's board is dropped. In Redis this is one key per window (`lb:day:2026-12-23`) with an expiry. Mention that a **sliding** 7-day window is a different problem: you'd need per-day buckets and summing, which is more expensive.

Week maths: 1970-01-01 (epoch 0) was a Thursday. Adding 3 days before dividing by a week makes buckets start on Monday.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function before(a: Rec, b: Rec): boolean {
  if (a.score !== b.score) return a.score > b.score;
  if (a.at !== b.at) return a.at < b.at;
  return a.seq < b.seq;
}

// Board.add: delete the old record, insert the updated one.
const old = this.recs.get(player);
if (old) this.order.delete(old);
const rec = { player, score: (old?.score ?? 0) + points, at, seq };
this.recs.set(player, rec);
this.order.insert(rec);

// Rank: count everything to the left on the way down.
indexOf(rec: Rec): number {
  let idx = 0, n = this.root;
  while (n) {
    if (n.rec === rec) return idx + size(n.left);
    if (before(rec, n.rec)) n = n.left;
    else { idx += size(n.left) + 1; n = n.right; }
  }
  return -1;
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `addScore` | O(log n) expected | Three boards, each a delete plus an insert. |
| `rank`, `score` | O(log n) / O(1) | |
| `top(k)` | O(k log n) | `at(i)` for each i. An in-order walk would be O(k + log n). |
| `around(p, n)` | O(n log N) | One `indexOf`, then `at(i)` for 2n+1 indexes. |
| `remove` | O(log n) | |
| Space | O(players) | Times three at most, for the window boards. |

## Common mistakes

1. **Sorting the whole array on every `top` or `rank`.** O(n log n) per request falls over at a few hundred thousand players.
2. **Updating the score in place inside the tree.** The node is now in the wrong position. Always delete and re-insert.
3. **No unique tie breaker.** Equal keys make deletes remove the wrong node, and ranks jump around between requests.
4. **Ties by player name.** It's deterministic but unfair, and not what the product asked for.
5. **Off-by-one ranks**: returning a 0-based index, or `around` not clipping at the ends.
6. **Weekly windows starting on Thursday** because epoch week buckets weren't shifted.
7. **Keeping every old window forever**, which leaks memory. Drop or expire them.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| accumulates scores | Points add up and `addScore` returns the total. |
| top(k) with ranks | Order and 1-based ranks, `k` bigger than the board, `k = 0`. |
| rank after changes, negative points | Delete and re-insert works in both directions (mistake 2). |
| invalid input | `NaN`, `Infinity`, negative `k`. |
| tie by achievement time | The L2 rule. |
| reaching a score again | Each update resets the time, even if the score returns to the same value. |
| same timestamp | The `seq` tie breaker (mistake 3). |
| 100k updates | O(log n) structure, not a sort (mistake 1). |
| daily board | Window boards are separate and keyed by UTC day. |
| weekly board resets on Monday | Week alignment (mistake 6). |
| around, clipping, per period | Index arithmetic (mistake 5). |

## How to test

```bash
cd practice/sde
npm test -- 033
npx vitest 033                  # watch mode
npx vitest run 033 -t "L2"      # one level
npm run test:solution -- 033
```

## Follow-up questions to expect

- **"Ten million players, thousands of updates a second."** Use a Redis sorted set: `ZINCRBY` to add points, `ZREVRANK` for rank, `ZREVRANGE` for top k, all O(log n). One sorted set handles tens of millions of members on one node. For ties by time, encode the score as `score * 2^k + (MAX_TS - ts)` in the double, or keep a secondary key.
- **"It no longer fits on one Redis node."** Shard by player. Each shard answers its own top k and you merge. Exact global rank then needs either a count from every shard (`ZCOUNT` above my score, summed) or approximate rank from score histograms ("you're in the top 3%"), which is what many large games show.
- **"Players in different regions or friend lists."** Keep separate sorted sets per region, or compute friend leaderboards on read: fetch scores for 200 friends and sort them, which is cheap.
- **"How do you handle the end of the week?"** Use one key per week with a TTL, and snapshot the final standings into a database for rewards before the key expires. Rewards must come from the snapshot, never from a live board that's still changing.
- **"What if score updates arrive out of order or twice?"** Make updates idempotent with an event id, or send absolute scores with a version and keep the highest version.
