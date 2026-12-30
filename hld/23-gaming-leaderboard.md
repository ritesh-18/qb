# 23 · Real-time gaming leaderboard

**Asked at:** Amazon, Dream11, MPL, Games24x7, Zynga, Microsoft (Xbox), Unity · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

A mobile game has 5 crore players. After every match, a player's score changes. Players want to see:

- The global top 10 or top 100.
- **Their own rank**: "You are #12,48,503".
- The players just above and below them ("you need 40 more points to pass Rahul").
- Their rank among friends.
- Separate leaderboards for today, this week, this season, and per region.

On a fantasy sports app like Dream11, a single contest may have lakhs of teams, and during a live cricket match every ball changes thousands of scores at once.

The interviewer wants to see that you:

- Know why a plain SQL `ORDER BY score DESC` with `COUNT(*) WHERE score > mine` does not scale for real-time ranks.
- Know the right data structure: **sorted sets** (Redis ZSET, backed by a skip list) give O(log n) updates and rank lookups.
- Can handle **ties**, **time-bounded leaderboards** (daily, weekly), **sharding** when one leaderboard is too big for one node, and **approximate ranks** for very large boards.
- Keep the durable source of truth separate from the fast ranking structure, and can rebuild one from the other.

## 1. Clarify requirements

### Questions to ask

| Question | Why it matters |
|---|---|
| How many players, and how many on one leaderboard? | One board of 5 crore entries vs many boards of 1 lakh. |
| How is the score computed? Total points, best single score, or a rating like Elo? | "Best score" needs max logic; "total" needs increments. |
| How often do scores change? | Update rate. |
| Real-time ranks, or is a few seconds delay OK? | Freshness target. |
| Exact rank for everyone, or exact top N and approximate for others? | Huge design simplification. |
| Which leaderboards: global, regional, friends, daily, weekly, seasonal? | Number of boards. |
| How are ties broken? | Needs a secondary sort key. |
| Do we need history (last week's final standings)? | Snapshots. |
| Are rewards paid based on rank? | Then correctness and auditability matter much more. |

### Functional requirements

1. Submit a score update for a player after a match.
2. Get top N players for a leaderboard.
3. Get a player's rank and score.
4. Get players around a given player (5 above and 5 below).
5. Friends leaderboard: rank among the player's friends.
6. Multiple boards: global all-time, weekly (resets Monday 00:00 IST), daily, per country or state.
7. Final standings saved at the end of each period, used for rewards.

### Non-functional requirements

| Property | Target |
|---|---|
| Update latency | Score reflected in rank within 1 to 2 seconds. |
| Read latency | Top N and my rank under 50 ms at p99. |
| Scale | 5 crore players, 1 crore daily active. |
| Availability | High; if ranking is degraded, gameplay must continue. |
| Consistency | Eventual is fine for display. Final standings for rewards must be exact and auditable. |
| Durability | No score update lost. |

### Out of scope

- Matchmaking and game servers.
- Anti-cheat in depth (mention score validation).
- Reward payout system.

## 2. Back-of-the-envelope estimates

All numbers are **assumptions**.

### Writes

- 1 crore daily active players, each playing 10 matches a day = 10 crore score updates per day.
- 10^8 / 86,400 ≈ **1,160 updates per second** average.
- Evening peak (8 p.m. to 11 p.m. IST) at 5 times average ≈ **6,000 updates per second**.
- Each update touches several boards (global, weekly, daily, country) = 4 writes. So about **24,000 sorted set writes per second** at peak.

For a fantasy sports live match: assume 50 lakh teams in contests for one match, and a wicket changes the points of every team that picked that bowler. If 30% picked him, that is 15 lakh score updates in a burst. This is a different shape (see deep dive 4).

### Reads

- Each player checks the leaderboard after each match and sometimes in between: assume 3 reads per match = 30 crore reads per day ≈ 3,500 per second average, **20,000 per second** peak.
- Top 100 is the same for everyone, so it is highly cacheable.

### Memory for sorted sets

- Redis sorted set entry: member (player id, about 16 bytes) + score (8 bytes) + skip list and hash table overhead. Assume about **100 bytes per entry** in practice.
- Global all-time board: 5 crore × 100 bytes = **5 GB**. Fits in one Redis node's memory.
- Weekly board: only players active that week, say 2 crore × 100 bytes = 2 GB.
- Daily: 1 crore × 100 bytes = 1 GB.
- 200 country boards together hold about the same number of entries as global: another 5 GB.
- Total about 13 GB, plus replicas. Comfortable on a few nodes.

### Durable storage

- Score events: 10 crore per day × 100 bytes = 10 GB per day. Keep 90 days ≈ 900 GB.
- Player scores table: 5 crore rows × 100 bytes = 5 GB.

## 3. API design

```
POST /v1/scores
Headers: Idempotency-Key: match_88123_player_42
Body:
{
  "playerId": "p_42",
  "matchId": "m_88123",
  "points": 350,
  "mode": "INCREMENT" | "BEST",
  "region": "IN-KA",
  "signature": "server-signed proof from the game server"
}
Response 202 { "accepted": true }
```

Scores should come from the **game server**, not the phone, so players cannot fake them. The signature proves the game server produced it.

```
GET /v1/leaderboards/{boardId}/top?limit=100
Response 200
{ "boardId": "weekly-2026-W40", "asOf": "...",
  "entries": [ { "rank": 1, "playerId": "p_9", "name": "Ananya", "score": 98120 }, ... ] }

GET /v1/leaderboards/{boardId}/players/{playerId}
Response 200 { "rank": 1248503, "score": 4210, "percentile": 75.03, "totalPlayers": 50000000 }

GET /v1/leaderboards/{boardId}/players/{playerId}/around?count=5
Response 200 { "entries": [ ...5 above, the player, 5 below... ] }

GET /v1/leaderboards/{boardId}/friends/{playerId}
Response 200 { "entries": [ { "rank": 1, "playerId": "p_77", "score": 5120 }, ... ] }
```

Board ids encode the type and period: `global`, `weekly-2026-W40`, `daily-2026-10-01`, `country-IN-weekly-2026-W40`.

## 4. Data model

### Durable store (source of truth)

**score_events** (append-only; Cassandra or a sharded SQL table)

| Column | Notes |
|---|---|
| player_id | Partition key |
| event_id | Unique (match_id + player_id); clustering key |
| points | |
| created_at | |

**player_scores** (current totals per board; SQL or DynamoDB)

| Column | Notes |
|---|---|
| board_id, player_id | PK |
| score | |
| achieved_at | When the score was reached; used for tie-breaks |
| updated_at | |

**final_standings** (written at the end of each period): board_id, rank, player_id, score. Used for rewards and history.

### Ranking store

Redis sorted sets, one per board:

```
ZADD lb:weekly-2026-W40 4210 p_42         # set score
ZINCRBY lb:weekly-2026-W40 350 p_42       # add points
ZREVRANK lb:weekly-2026-W40 p_42          # rank (0-based, highest first)
ZREVRANGE lb:weekly-2026-W40 0 99 WITHSCORES   # top 100
ZSCORE lb:weekly-2026-W40 p_42
ZCARD lb:weekly-2026-W40                  # total players
```

`ZADD` with the `GT` option (Redis 6.2+) only updates if the new score is greater, which implements "best score" boards atomically.

### Why Redis sorted sets

A sorted set keeps members ordered by score using a **skip list** (a linked list with extra "express lane" pointers at several levels, giving O(log n) search, insert and rank) plus a hash table for O(1) score lookup by member. That gives:

| Operation | Complexity |
|---|---|
| Update score | O(log n) |
| Get rank of a player | O(log n) |
| Top N | O(log n + N) |
| Players around a rank | O(log n + k) |

With SQL, "what is my rank" is `SELECT COUNT(*) FROM scores WHERE board = ? AND score > ?`. Even with an index on score, counting crores of rows per request at 20,000 reads per second is far too slow.

## 5. High-level architecture

```mermaid
flowchart LR
    GS[Game servers] -->|signed score| API[Score API]
    API --> K[[Kafka: score-events<br/>partitioned by playerId]]
    K --> SW[Score writer]
    SW --> DB[(Durable store: score_events, player_scores)]
    SW --> R[(Redis cluster: sorted sets per board)]
    APP[Player app] --> LB[Leaderboard read API]
    LB --> C[(Cache: top-N per board, 1-2 s TTL)]
    LB --> R
    LB --> PS[Player profile service: names, avatars]
    LB --> FS[Friends service]
    CRON[Period closer: end of day/week] --> R
    CRON --> FIN[(final_standings)]
    REB[Rebuild job] --> DB
    REB --> R
```

### Flow 1: a score update

1. A match ends. The game server computes points and calls the Score API with an idempotency key (`matchId + playerId`).
2. The API validates the signature and basic sanity (points within the possible range for that game mode), then publishes to Kafka. Returns 202.
3. The score writer consumes the event:
   - Inserts into `score_events` (duplicate event ids are ignored, which gives idempotency).
   - Updates `player_scores` for each affected board.
   - Updates Redis for each board: `ZINCRBY` for totals, or `ZADD GT` for best-score boards. Use a pipeline so the 4 board updates go in one round trip.
4. Within about a second, the new rank is visible.

### Flow 2: viewing the leaderboard

1. App calls `GET /top?limit=100`. The read API checks a local or shared cache (TTL 1 to 2 s); on miss, `ZREVRANGE` from Redis.
2. The API enriches player ids with names and avatars from the profile service (batched, cached).
3. App calls `GET /players/{me}`: `ZREVRANK` + `ZSCORE` + `ZCARD` directly from Redis. Not cached, because it is per player and should be fresh.
4. `GET /around`: get my rank r, then `ZREVRANGE board r-5 r+5`.

### Flow 3: end of week

1. At Monday 00:00 IST, the period closer stops writes to `weekly-2026-W40` (new events go to `W41`, since the board id is computed from the event time).
2. After a grace period for late events (say 5 minutes), it snapshots the final sorted set into `final_standings` in the durable store, verifies counts against `player_scores`, and hands off to the rewards system.
3. The old Redis key gets a TTL (say 7 days) and then disappears.

## 6. Deep dives

### Deep dive 1: ties

Two players with 4,210 points. Who is ranked higher? Redis orders equal scores by member name (lexicographically), which is arbitrary and unfair.

Common rules: whoever reached the score **first** ranks higher.

**Trick: encode the tie-breaker into the score.** Redis scores are 64-bit floats (doubles), which represent integers exactly up to 2^53 (about 9 × 10^15). Build a composite:

```
composite = points × 10^10 + (MAX_TS - achieved_at_seconds)
```

- `MAX_TS` is a fixed future time, for example 9,999,999,999 (year 2286).
- An earlier `achieved_at` gives a larger remainder, so it ranks higher among equal points.
- Points up to about 9 × 10^5 fit before hitting 2^53. If scores can be larger, use a coarser timestamp (minutes or days since season start) to free up digits.

Decode for display: `points = floor(composite / 10^10)`.

Alternative: allow shared ranks ("dense" or "standard competition" ranking: 1, 2, 2, 4). For that, rank = `ZCOUNT board (score +inf` + 1, which counts players with a strictly higher score. Product decides which style.

### Deep dive 2: one board too big for one node

5 crore entries in 5 GB fits on one Redis node, but suppose the game grows to 50 crore players, or updates exceed one node's capacity (roughly 1 lakh simple ops per second per node, an assumption). How do we shard a single sorted set?

**Option A: shard by player id (hash).** Each shard holds a random subset of players, sorted.
- Update: go to the player's shard. Easy.
- Top N: ask every shard for its top N and merge (scatter-gather). Fine for N = 100 and 10 shards.
- My rank: my rank on my shard is not my global rank. Global rank = sum over all shards of `ZCOUNT shard (myScore, +inf)`. That is one O(log n) call per shard. With 10 shards, 10 parallel calls. Acceptable.

**Option B: shard by score range.** Shard 1 holds scores 0 to 1,000, shard 2 holds 1,001 to 5,000, and so on.
- My rank = (number of players in all higher-score shards, which are cached counts) + my rank in my shard. One call plus a lookup.
- Top N: only the highest shard.
- Problem: when a player's score crosses a boundary, move them between shards (remove from one, add to another). Score distributions are uneven (most players have low scores), so ranges must be tuned, and the busy low-score shard can become hot.

**What I'd choose:** Option A for simplicity and even load, since parallel `ZCOUNT` across a handful of shards is cheap. Option B if rank reads dominate and score distribution is stable.

### Deep dive 3: approximate ranks for the long tail

Does player #3,12,48,503 need to know they are exactly #3,12,48,503 and not #3,12,48,000? Usually not. Many games show "Top 1%" or "Rank ~3.1 crore" beyond some point.

**Approach: exact top, bucketed rest.**
- Keep an exact sorted set only for the top 1 lakh players.
- For everyone else, keep a **histogram** of scores: count of players in each score bucket (for example buckets of 10 points). Store in a small hash: `bucket -> count`.
- Approximate rank = (players in all higher buckets) + (position estimate inside the bucket).
- Updating is O(1): decrement the old bucket, increment the new one.

This cuts memory and lets us scale to crores of players on small infrastructure, and it is honest because we show "about" for the long tail.

### Deep dive 4: fantasy sports, many updates at once

On a fantasy app, a wicket in a live match updates the score of every team that has that bowler. With 15 lakh affected teams across many contests, that is 15 lakh sorted-set updates from one event.

Ideas:

1. **Recompute rather than increment per team.** A team's score is the sum of its 11 players' points (with captain multipliers). Keep player points per match in one small map. When a ball event arrives, update the player points (a few writes), then recompute affected contest leaderboards in a batch job that runs every few seconds.
2. **Batch updates per contest.** For each contest, compute all new team scores in memory and write them with a pipelined `ZADD` of thousands of members at once. Redis handles large pipelines efficiently.
3. **Throttle the refresh rate.** Users do not need sub-second rank changes. Recompute every 15 to 30 seconds during a match, and show "updated 10 s ago".
4. **Partition by contest.** Each contest is its own board. Big "mega contests" with lakhs of teams get dedicated shards; small private contests share shards.
5. **Final ranks for payouts** are computed by a separate, careful batch job after the match, from the durable store, and audited before money moves.

## 7. Scaling and bottlenecks

**Writes.** Kafka partitioned by player id keeps each player's updates in order. Multiple score writer instances consume in parallel. Pipeline Redis writes.

**Reads.**
- Top N: cache per board with 1 to 2 second TTL; one Redis call per board per second regardless of how many users ask.
- My rank: direct to Redis replicas. Read replicas spread load (with slight lag, fine for display).
- Names and avatars: cached profile lookups.

**Hot keys.** The global board key is hot for both reads and writes. Reads: caching top N and reading ranks from replicas. Writes: if one key exceeds one node's capacity, shard the board (deep dive 2) or batch updates (coalesce multiple updates for the same player in a 200 ms window into one).

**Many boards.** Daily, weekly and regional boards multiply keys, not load per key. Spread across the Redis cluster by key hash.

**Friends leaderboard.** A player has, say, up to 500 friends. Fetch friend ids from the friends service, then `ZMSCORE board friend1 friend2 ...` (one call returning all scores), sort in the app, return. O(F) per request with F friends. Cache for a few seconds. Do not create a sorted set per player's friend list; it would need fan-out writes on every score change.

**Time-bounded boards.** Naming keys by period (`weekly-2026-W40`) means no explicit reset is needed: a new week writes to a new key. Old keys expire.

## 8. Reliability and failure handling

| Failure | Impact | Handling |
|---|---|---|
| Redis node fails | Board unavailable on that node | Replica promotion (Redis Sentinel or cluster failover). Some recent writes may be lost due to async replication; replay recent score events from Kafka (writes are idempotent per board via `ZADD` of the absolute score from `player_scores`). |
| Redis data lost completely | All ranks gone | Rebuild job reads `player_scores` from the durable store and bulk loads sorted sets. 5 crore entries with pipelining takes minutes. Show "leaderboard updating" meanwhile; gameplay continues. |
| Score writer lag | Ranks stale | Show "as of" time. Scale consumers. |
| Duplicate score events | Double points | Idempotency key per match and player; `score_events` unique constraint; writer skips duplicates. |
| Cheating: fake scores | Unfair boards | Scores only from game servers with signatures; anomaly checks (scores far above normal); manual review before rewards. Remove cheaters with `ZREM`. |
| End-of-week snapshot fails | Rewards delayed | Retry; snapshot is from a frozen key, so it can be re-run safely. Verify against durable store. |

**Durable store is the truth; Redis is a view.** Any time you are unsure, rebuild Redis from the durable store. For rewards, always compute final standings from the durable store or a verified snapshot, never from a live cache alone.

**INCREMENT and replay:** `ZINCRBY` is not idempotent. If the writer crashes after updating Redis but before committing its Kafka offset, the event is processed again and points are added twice. Fixes: (a) write the absolute score from `player_scores` using `ZADD` instead of `ZINCRBY`, where `player_scores` is updated transactionally with the event's unique id; or (b) a Lua script that checks and records the event id in Redis before incrementing.

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Why |
|---|---|---|---|
| Ranking structure | Redis sorted set | SQL ORDER BY / COUNT | O(log n) rank vs scanning crores of rows |
| Source of truth | Durable DB + event log | Redis only (with AOF persistence) | Rewards need auditable data; Redis can lose recent writes |
| Write path | Async via Kafka | Direct sync update | Absorbs bursts, allows replay |
| Ties | Composite score with time | Lexicographic default | Fair and explainable |
| Large board | Shard by player + scatter ZCOUNT | Shard by score range | Even load, simpler moves |
| Long tail | Approximate via histogram | Exact for all | Cuts memory; users do not need exact far ranks |
| Friends board | Compute on read | Precomputed per player | Avoids huge fan-out on each update |
| Periods | Key per period | Reset by deleting | No reset race; history preserved |

## 10. Follow-up questions

**1. How do you show "you need 40 points to pass Rahul"?**
Get my rank r, then `ZREVRANGE board r-1 r-1 WITHSCORES` gives the player just above. Subtract scores.

**2. How do you get a player's percentile?**
`percentile = 100 × (1 - rank / total)` where rank comes from `ZREVRANK` (0-based) and total from `ZCARD`. Cache `ZCARD` for a few seconds.

**3. How would you support a "last 7 days rolling" board instead of calendar week?**
Keep 7 daily boards and compute the rolling board by `ZUNIONSTORE rolling7 7 daily-1 ... daily-7` every few minutes. Expensive for huge boards, so do it periodically, not per request. Or keep per-player rolling sums in the durable store and write them to a single sorted set as they change, subtracting points that fall out of the window via scheduled jobs.

**4. How would you handle 1 lakh tournaments running at once, each with 100 players?**
Each tournament is a small sorted set, spread across the cluster by key. Tiny per key; the cluster handles many keys easily. Expire keys after the tournament ends and results are saved.

**5. What if we need the leaderboard in multiple regions?**
Writes go to a home region per board (for a global board, one primary region). Other regions read from replicas, accepting a second or two of lag. For regional boards, keep them in their region.

**6. Could you do this in SQL at small scale?**
Yes. For one lakh players, `SELECT COUNT(*) WHERE score > ?` with an index is fine, and a window function `RANK() OVER (ORDER BY score DESC)` can generate snapshots. Explain where it stops scaling.

**7. How do you prevent a player who has been banned from appearing?**
Remove from all boards (`ZREM`) and mark banned in the durable store; the rebuild job filters banned players. For display, the read API also filters by a banned set as a safety net.

**8. How would you handle score decay (older achievements count less)?**
Instead of decaying everyone's score continuously, store scores as `points × e^(λ × t)` with a growing factor for newer events (a common trick: grow new scores instead of shrinking old ones). Rankings stay correct because relative order is the same. Periodically rescale to avoid overflow.

## 11. Common mistakes

- Using `SELECT COUNT(*) WHERE score > mine` for every rank request at large scale.
- Making Redis the only copy of scores when rewards depend on them.
- Using `ZINCRBY` with at-least-once delivery and no idempotency, so replays double count.
- Ignoring ties, or not knowing that Redis breaks ties by member name.
- Creating a sorted set per player for friends leaderboards.
- Resetting weekly boards by deleting the key at midnight, creating a race with late updates and losing history.
- Accepting scores directly from the client.
- Sharding a board by player and then reporting the local rank as the global rank.

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0 to 5 | Clarify: players, board types, score type (total or best), ties, exact vs approximate rank, rewards. |
| 5 to 9 | Estimates: updates per second, reads per second, memory per board. Conclude the global board fits in memory. |
| 9 to 12 | APIs: submit score, top N, my rank, around me, friends. |
| 12 to 17 | Data model: durable score events and player scores; Redis sorted sets; why skip lists. |
| 17 to 24 | Architecture: game server, Kafka, writer, Redis, read API with cache, period closer, rebuild. Walk flows. |
| 24 to 36 | Deep dives: ties with composite score (3 min), sharding a huge board (4 min), approximate ranks (2 min), fantasy sports burst or idempotency (3 min). |
| 36 to 41 | Scaling, hot keys, failures and rebuild. |
| 41 to 45 | Trade-offs and follow-ups. |

## Practise it

1. Compute the composite score for two players with 4,210 points, one at timestamp 1,727,764,800 and one at 1,727,764,900, using `MAX_TS = 9,999,999,999`. Confirm the earlier one ranks higher.
2. With 3 shards by player id, write out the calls needed to get a player's global rank. How many network round trips if done in parallel?
3. Draw a skip list with 8 elements and show how a search for the 6th element skips ahead.
4. Explain to a friend, in under 2 minutes, why `ZINCRBY` plus Kafka at-least-once can double count, and two ways to fix it.
5. Redo the estimates for a fantasy sports mega contest with 20 lakh teams. Does one Redis key hold it? How often would you recompute?
6. Do a timed mock. At minute 25, have your partner say "the product wants a friends leaderboard". Practise the compute-on-read answer.
