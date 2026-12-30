# 05 · News feed (Facebook, LinkedIn)

**Asked at:** Meta, LinkedIn, Amazon, Twitter/X, Sharechat, Dailyhunt, Microsoft · **Level:** SDE-2 · **Time:** 45 to 60 minutes

---

## What the interviewer is looking for

A news feed shows each user a list of recent posts from people and pages they follow, usually ranked. The central question is **when to build each user's feed**:

- **Fan-out on write (push)**: when someone posts, copy the post ID into every follower's feed.
- **Fan-out on read (pull)**: when a user opens the app, fetch recent posts from everyone they follow and merge.
- **Hybrid**: push for normal users, pull for celebrities.

The interviewer wants to see that you:

- Understand the celebrity problem (an account with 5 crore followers posting once means 5 crore writes).
- Design the feed cache and pagination properly.
- Separate candidate generation from ranking.
- Handle read-heavy load with caching and precomputation.
- Think about freshness, deletes, privacy and edits.

A story to use: imagine a famous cricketer with 5 crore followers posts a photo right after India wins a match. With pure fan-out on write, the system tries to insert 5 crore rows in a burst, and every other user's posts get stuck behind that work for minutes. Fans complain that their friends' posts aren't showing up. This is the classic reason for the hybrid model.

---

## 1. Clarify requirements

### Questions to ask

1. Is the relationship one-way (follow, like Twitter/Instagram) or two-way (friends, like Facebook)? LinkedIn has both connections and follows.
2. What can be in a post: text, images, video, links?
3. Is the feed chronological or ranked?
4. Scale: DAU, average follows per user, posts per day, max followers for one account?
5. How fresh must the feed be? Is a new post appearing within 1 minute OK?
6. Do we need likes, comments, shares in this design, or just the feed?
7. Ads in the feed?

### Functional requirements (agreed)

- Users create posts (text plus optional media).
- Users follow other users and pages (one-way).
- The home feed shows posts from followed accounts, ranked, with infinite scroll.
- Likes and comment counts appear on each post.
- Deleted posts disappear from feeds.

### Non-functional requirements

- **Scale**: 30 crore (300 million) DAU (assumption).
- **Latency**: feed load p99 under 300 ms server-side.
- **Freshness**: a new post appears in followers' feeds within about 1 minute (seconds for most).
- **Availability**: 99.95%+. Showing a slightly stale feed is far better than showing an error.
- **Consistency**: eventual. A follower seeing a post 30 seconds late is fine. The author must see their own post immediately (read-your-writes).

### Out of scope

- The ML model internals for ranking (we'll describe the pipeline, not train the model).
- Ads auction, messaging, search, stories.

---

## 2. Back-of-the-envelope estimates

Assumptions:

- 30 crore DAU.
- Each user opens the feed 10 times a day, each open fetches 2 pages of 20 posts.
- 10% of DAU post once a day → 3 crore posts per day.
- Average user follows 200 accounts. Average follower count is also about 200, but heavily skewed: some accounts have crores.
- Post metadata about 1 KB; media stored separately.

**Feed reads**

- 30 crore × 10 opens × 2 pages = 600 crore (6 billion) page requests per day.
- 6,000,000,000 ÷ 86,400 ≈ **70,000 feed requests per second** average.
- Peak (evening plus events), assume 3x: **about 2 lakh (200,000) per second**.

**Post writes**

- 3 crore ÷ 86,400 ≈ **350 posts per second** average, maybe 1,500 at peak.

**Fan-out writes (if we push to everyone)**

- 350 posts/s × 200 average followers = **70,000 feed inserts per second** average.
- But one celebrity post with 5 crore followers = 5 crore inserts in one go. At 1 lakh inserts per second, that alone takes over 8 minutes.

**Feed cache storage**

- Store the latest 500 post IDs per user feed, each entry about 16 bytes (post ID + score or timestamp).
- 500 × 16 = 8 KB per user.
- For 30 crore DAU: 300,000,000 × 8 KB = **2.4 TB**. Too big for one Redis node, fine for a Redis cluster (say 40 nodes with 64 GB each, plus replicas). We can also keep feeds only for users active in the last 30 days.

**Post storage**

- 3 crore posts/day × 1 KB = 30 GB per day → about 11 TB per year for metadata. Media is much larger and lives in object storage + CDN.

**What the numbers tell us**

- Read-heavy: about 200 times more feed reads than posts. Precompute feeds.
- Fan-out cost is dominated by a few huge accounts. Use a hybrid.
- Feed cache is a few TB, so a sharded in-memory store.

---

## 3. API design

### Create a post

```
POST /v1/posts
Idempotency-Key: 5b1f...
{
  "text": "Shipped our new search today.",
  "media_ids": ["med_123"],        // uploaded earlier via pre-signed URL
  "visibility": "public"           // public | followers | connections
}

201 Created
{ "post_id": "p_01JFH...", "created_at": "2026-12-23T06:30:00Z" }
```

### Get home feed

```
GET /v1/feed?cursor=eyJzY29yZSI6...&limit=20

200 OK
{
  "items": [
    {
      "post_id": "p_01JFH...",
      "author": { "id": "u_42", "name": "Asha Rao", "avatar_url": "..." },
      "text": "...",
      "media": [{ "url": "https://cdn.../p/xyz_720.jpg", "type": "image" }],
      "like_count": 1203,
      "comment_count": 88,
      "liked_by_me": false,
      "created_at": "..."
    }
  ],
  "next_cursor": "eyJzY29yZSI6..."
}
```

**Cursor pagination, not offsets.** With offset pagination, if 5 new posts arrive between page 1 and page 2, the user sees duplicates. A cursor encodes "continue after this (score, post_id)", so pages are stable.

### Follow / unfollow

```
POST   /v1/users/{id}/follow
DELETE /v1/users/{id}/follow
```

### Like

```
POST /v1/posts/{post_id}/like
DELETE /v1/posts/{post_id}/like
```

### User timeline (profile page)

```
GET /v1/users/{id}/posts?cursor=...
```

---

## 4. Data model

### Posts (sharded MySQL/Postgres, or Cassandra)

| Column | Notes |
|---|---|
| `post_id` | PK, Snowflake ID (time-sortable) |
| `author_id` | Indexed |
| `text`, `media_ids`, `visibility` | |
| `created_at`, `deleted_at` | |

Index `(author_id, post_id DESC)` for "posts by author", which is how we build pull-based feeds and profile pages. Shard by `author_id` so one author's posts sit together.

### Follow graph

`follows(follower_id, followee_id, created_at)`, stored twice:

- `following_by_user`: partition by `follower_id` → "who do I follow" (used for fan-out on read).
- `followers_by_user`: partition by `followee_id` → "who follows me" (used for fan-out on write).

Store in a wide-column store or a sharded SQL table. Also keep `follower_count` per user, to decide if an account is a "celebrity".

### Feed cache (Redis sorted sets)

```
feed:{user_id} → sorted set of post_id, score = timestamp (or rank score)
```

Trimmed to the latest 500 to 1,000 entries. Stores only IDs, not content.

### Post content cache (Redis / Memcached)

`post:{post_id} → serialized post` and `user:{id} → name, avatar`. Hydration (turning IDs into full posts) reads from here.

### Engagement counters

`likes(post_id, user_id)` stored in a sharded store; counts in Redis (`likes:{post_id}`), periodically persisted. Exact counts are not needed in real time.

### Why these stores

- Posts: relational DB sharded by author works well (Instagram has publicly described sharding PostgreSQL by user). Cassandra also fits.
- Feeds: Redis sorted sets give O(log n) insert and fast range reads by score. Perfect for "top 20 after this cursor".
- Graph: wide-column store for huge adjacency lists. A graph database isn't needed because we only do one-hop queries.

---

## 5. High-level architecture

```mermaid
flowchart LR
    U[Client] --> LB[Load balancer / API gateway]
    LB --> PS[Post service]
    LB --> FS[Feed service]
    LB --> GS[Graph service]
    PS --> PDB[(Posts DB<br/>sharded by author)]
    PS --> K[[Kafka: post_created]]
    K --> FO[Fan-out workers]
    FO --> GS
    GS --> GDB[(Follow graph)]
    FO --> FC[(Feed cache<br/>Redis sorted sets)]
    FS --> FC
    FS --> CEL[Celebrity post merge<br/>pull recent posts]
    CEL --> PC[(Post cache)]
    FS --> RK[Ranking service]
    FS --> PC
    PC --> PDB
    U -- media --> CDN[CDN]
```

### Flow 1: a normal user (1,000 followers) posts

1. Post service writes the post to the Posts DB.
2. Adds the post to the author's own feed cache immediately (so they see it: read-your-writes).
3. Publishes `post_created` to Kafka.
4. Fan-out workers read the event, fetch follower IDs from the graph service in pages of 1,000, and `ZADD feed:{follower} score post_id` for each, trimming to 500 entries.
5. Only followers who've been active recently get a feed entry. Inactive users' feeds are built on demand when they return.

### Flow 2: a celebrity (5 crore followers) posts

1. Same write to Posts DB.
2. Fan-out workers see `follower_count > threshold` (say 1 lakh) and **do not fan out**. The post is only added to a `celebrity_posts:{author_id}` list (or simply read from the Posts DB by author index).

### Flow 3: a user opens the feed

1. Feed service reads the top 200 IDs from `feed:{user_id}`.
2. Feed service gets the list of celebrities this user follows (usually a small number), and pulls their last N posts from the post cache.
3. Merges both lists (candidates).
4. Ranking service scores candidates (recency, affinity to author, engagement, content type).
5. Takes the top 20, hydrates them from the post cache (batch `MGET`), adds counters and "liked by me".
6. Returns the page and a cursor. The ranked candidate list is cached for this session for a few minutes, so the next page is consistent.

---

## 6. Deep dives

### Deep dive 1: push vs pull vs hybrid

| | Fan-out on write (push) | Fan-out on read (pull) | Hybrid |
|---|---|---|---|
| Post cost | O(followers) writes | 1 write | O(followers) for normal users only |
| Feed read cost | 1 cache read | O(following) reads + merge | 1 cache read + a few celebrity reads |
| Read latency | Very low | Higher, grows with following count | Low |
| Celebrity problem | Huge write burst | None | Solved |
| Wasted work | Fan-out to inactive users | None | Skip inactive users |
| Freshness | Delayed by fan-out queue | Always fresh | Mostly fresh |

**Choice:** hybrid. The threshold (say 1 lakh followers) is tunable. Twitter has publicly described a similar mixed approach for timelines.

Edge refinements:

- **Inactive users**: skip fan-out to users not seen in 30 days. When they return, build their feed by pull, then switch back to push.
- **Many celebrities**: a user who follows 2,000 celebrity accounts makes the pull step expensive. Cap the number of celebrity sources merged per request and rely on ranking.

### Deep dive 2: ranking

A chronological feed is simple, but most products rank. Keep ranking in its own service with a clear pipeline:

1. **Candidate generation**: about 500 candidates from the feed cache and celebrity pulls (plus, optionally, recommended posts from accounts the user doesn't follow).
2. **Filtering**: remove deleted posts, posts from blocked or muted users, already-seen posts, and posts the user can't see because of visibility settings.
3. **Scoring**: a model predicts probabilities like P(like), P(comment), P(hide). Combine into a score with weights. Simple version: `score = affinity(author) × engagement × time_decay(age)`.
4. **Re-ranking for diversity**: don't show 5 posts from the same author in a row; mix content types.
5. **Feature store**: features like "how often does this user interact with this author" are precomputed in batch and stored in a low-latency store (Redis, Cassandra).

Latency budget: scoring 500 candidates must fit in about 50 to 100 ms. Use a light model for a first pass, a heavier one on the top 100.

### Deep dive 3: feed cache design and pagination

- `feed:{user_id}` sorted set, trimmed to 500 IDs. 2.4 TB total; shard by `user_id` across a Redis cluster.
- Score by post timestamp in the cache (stable), apply ranking at read time.
- **Cursor**: for ranked feeds, rank once on the first page request, store the ranked list in a short-lived session cache (`session_feed:{user_id}:{session_id}`, TTL 10 minutes), and return cursors as offsets into that list. For chronological feeds, the cursor is `(timestamp, post_id)` of the last item.
- **New posts while scrolling**: don't insert them into the current session list (that causes jumps). Show "New posts" at the top; pulling to refresh starts a new session.
- **Cache miss** (user's feed expired or Redis node lost): rebuild by pull from followed accounts. This is slower (maybe 500 ms) but correct, and only happens once.

### Deep dive 4: deletes, edits, privacy and counts

- **Deletes**: don't try to remove the ID from crores of feed caches. Mark the post deleted in the Posts DB and post cache. Hydration skips deleted posts. Lazy deletion is much cheaper.
- **Edits**: feeds store only IDs, so hydration always shows the latest content.
- **Unfollow**: filter at read time (check the follow graph for the authors in the candidate list, cached), and optionally clean up the feed cache in the background.
- **Blocks and privacy**: re-check visibility at hydration time. Never trust a precomputed feed to be permission-correct.
- **Like counts**: increment a Redis counter, flush to the DB in batches. Showing 1,203 when the truth is 1,207 is fine. For very hot posts, use sharded counters (`likes:{post}:{0..9}`) and sum them.

---

## 7. Scaling and bottlenecks

| Area | Problem at scale | Fix |
|---|---|---|
| Feed reads | 2 lakh/s | Feed cache in Redis cluster; stateless feed service autoscaling |
| Hydration | 20 posts × 2 lakh/s = 40 lakh post lookups/s | Post cache with high hit rate; batched `MGET`; local in-process cache for very hot posts |
| Fan-out | Spikes from big accounts | Hybrid; Kafka buffers; fan-out workers autoscale on lag |
| Posts DB | Hot author partitions | Cache post content; celebrity posts are read from cache, not DB |
| Graph reads | Follower lists for fan-out | Paged reads, cached for popular accounts |
| Ranking | CPU heavy | Two-stage ranking; precomputed features; GPU/CPU model serving autoscaling |
| Media | Bandwidth | CDN with multiple resolutions |

**Hot keys**: when a celebrity's post goes viral, `post:{id}` and its like counter are read by crores. Replicate the key across cache nodes or cache it locally in each feed server for a few seconds.

---

## 8. Reliability and failure handling

| Failure | Effect | Handling |
|---|---|---|
| Fan-out workers lag | Posts appear late in feeds | Kafka buffers; autoscale; alert on lag; the author still sees their own post |
| Redis feed node down | Some users' feeds missing | Replica failover; rebuild missing feeds by pull |
| Ranking service down or slow | No ranked feed | Timeout at 100 ms, fall back to chronological order |
| Post cache down | Hydration hits DB | Rate-limit DB reads, serve partial feeds, degrade images |
| Graph service down | Fan-out stalls | Retry from Kafka; reads still work from existing feed caches |
| Whole region down | | Route users to another region; feed caches there may be colder, rebuild on demand |

Degradation ladder: full ranked feed → chronological feed → cached stale feed → "trending posts" fallback. Never show an empty screen if you can avoid it.

---

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Trade-off |
|---|---|---|---|
| Feed generation | Hybrid push/pull | Pure push or pure pull | Fast reads without celebrity bursts; more complex |
| Feed cache contents | Post IDs only | Full posts | Small memory, edits/deletes for free; costs a hydration step |
| Ranking time | At read time | Precomputed ranked feeds | Fresh signals; more CPU per request |
| Pagination | Cursor + session snapshot | Offset | Stable pages; more state |
| Deletes | Lazy (filter on read) | Eager removal | Cheap; small read-time cost |
| Counts | Approximate, async | Exact, synchronous | Scalable; slightly stale numbers |
| Posts storage | Sharded SQL by author | Cassandra | Familiar, transactional; Cassandra for more writes |

---

## 10. Follow-up questions

**Q1. How do you pick the celebrity threshold?**
From numbers: fan-out capacity per second and acceptable delay. If workers do 5 lakh inserts/s and we want each post fanned out within 10 seconds, the threshold should keep the busiest seconds under 50 lakh inserts. Start at around 1 lakh followers and tune with metrics.

**Q2. How would you add "posts from accounts you don't follow" (recommendations)?**
Add another candidate source: a recommendation service that returns candidates based on interests and similar users. The ranking pipeline merges all sources. This is how modern feeds mix followed and suggested content.

**Q3. How do you show "3 new posts" while the user is on the page?**
The client polls a lightweight endpoint every 30 to 60 seconds (`GET /feed/new_count?since=cursor`) or receives a push over an existing connection. It doesn't auto-insert posts.

**Q4. How would a two-way friendship model (Facebook) change things?**
The graph becomes symmetric and the max degree is capped (Facebook caps friends, while pages have unlimited followers). Pages behave like celebrities. Privacy checks are more complex (friends-of-friends visibility).

**Q5. How do you make sure a user doesn't see the same post twice across sessions?**
Keep a "seen" set per user (a Bloom filter or a Redis set of recent post IDs, TTL a few days), and filter or down-rank seen posts.

**Q6. A user follows 5,000 accounts. Does pull become too slow?**
For pull-based parts, yes if we query all 5,000. That's another reason push is the default: the feed cache already has their posts merged. For the celebrity part, cap the number of sources and rely on per-author "latest post" caches.

**Q7. How do you A/B test ranking changes?**
The ranking service takes an experiment bucket per user. Log impressions and engagement per bucket. Compare metrics like time spent, likes per session and hides.

**Q8. How do you handle a viral post's like counter being updated 1 lakh times a second?**
Sharded counters in Redis plus local batching per app server (aggregate likes for 1 second, then one INCRBY). Show approximate counts.

---

## 11. Common mistakes

1. Only describing pull, which can't hit latency targets at this scale.
2. Only describing push, and not knowing about the celebrity problem.
3. Storing full post objects in every feed.
4. Offset pagination for an infinite feed.
5. Forgetting the author must see their own post immediately.
6. Eagerly deleting posts from millions of feeds.
7. No fallback when ranking is slow.
8. Ignoring privacy and blocks at read time.

---

## 12. How to run the 45 minutes

| Minute | What to do |
|---|---|
| 0 to 5 | Clarify: follow vs friend, ranked or chronological, scale, freshness |
| 5 to 9 | Estimates: feed reads/s, posts/s, fan-out writes, cache size |
| 9 to 13 | API: create post, get feed with cursor, follow |
| 13 to 17 | Data model: posts, graph (two directions), feed sorted sets |
| 17 to 25 | Architecture; flows for normal post, celebrity post, feed read |
| 25 to 32 | Deep dive: push vs pull vs hybrid with the table |
| 32 to 37 | Deep dive: ranking pipeline |
| 37 to 41 | Pagination, deletes, counts; scaling hot posts |
| 41 to 45 | Failures and degradation ladder, summary |

---

## Practise it

1. Fill in the push/pull/hybrid comparison table from memory.
2. Calculate the feed cache size for 10 crore and 50 crore DAU with 500 and 1,000 IDs per user.
3. Explain the celebrity problem with numbers in under a minute.
4. Draw the 4-stage ranking pipeline and explain each stage in one sentence.
5. Variation drill: design the Twitter/X "For you" and "Following" tabs. What's shared and what's different?
