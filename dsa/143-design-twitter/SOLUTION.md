# 143 · Design Twitter (feed): Solution and analysis

## Why interviewers ask this

- **It's a design question small enough to code in 40 minutes.** You choose the data structures (who follows whom, where tweets live) and then write one non-trivial algorithm: merging sorted lists with a heap.
- **It's the coding version of a famous system design question.** "Design the Twitter timeline" is a standard HLD round. This version checks that you understand the core read path before you add caches, fan-out and sharding.
- **It tests the "merge k sorted lists" pattern** in a setting where you have to recognise it yourself. Nobody says "heap" in the problem.
- **L3 tests API design:** offset-based paging breaks when new items arrive, which is why real feed APIs (Twitter/X, Instagram, Slack) use cursors.

**At SDE-2 level, they expect you to:** pick clean data structures, write the heap merge (or explain it clearly if allowed to use a priority queue library), handle the self-follow and unfollow edge cases, and discuss how this changes at real scale (fan-out on write vs on read).

## How to recognise this pattern

- "Top k / most recent k from **several** sources, each already sorted."
- Merging sorted streams: log files from many servers, search results from many shards, rows from many sorted runs in an external sort.
- A brute force that "collects everything and sorts" when you only need a few results.

Other problems that use it: **Merge k Sorted Lists**, **Find K Pairs with Smallest Sums**, **Kth Smallest Element in a Sorted Matrix**, **Smallest Range Covering Elements from K Lists**.

## The key idea

Store each user's tweets in a list, oldest first. Each list is already sorted by time. The feed is a **k-way merge** of the lists of the user and their followees, stopped after 10 items.

```
global post counter (seq):  1   2   3   4   5   6   7
user 1 tweets:  [seq 1, seq 4, seq 7]          newest at the end
user 2 tweets:  [seq 2, seq 5]
user 3 tweets:  [seq 3, seq 6]

heap starts with each list's newest:  {7 (u1), 5 (u2), 6 (u3)}
pop 7  → push u1's next: 4         heap {6, 5, 4}
pop 6  → push u3's next: 3         heap {5, 4, 3}
pop 5  → push u2's next: 2         heap {4, 3, 2}
...  stop after 10 pops.
```

The heap never holds more than one entry per author, so its size is at most F + 1 (F = followees). Each feed costs O(F) to build the heap plus O(10 · log F) to pop.

**Use a global counter for time, not `Date.now()`.** Two tweets in the same millisecond would tie, and tests would depend on the clock. A counter gives a strict order.

## Approaches

**1. Brute force: one global list.** Append every tweet to one array. For a feed, scan backwards and keep tweets whose author is the user or a followee, stopping at 10.

```
for i from tweets.length-1 down to 0:
  if tweets[i].author in followees ∪ {user}: add; stop at 10
```

Fast when the user follows popular, active people. Terrible when they follow quiet accounts: you might scan all 200,000 tweets to find 10. O(T) per feed, T = total tweets.

**2. Better: collect and sort.** Gather every tweet from each followee's list, sort by time, take 10. O(N log N) where N is the followees' total tweet count. In the L2 test that's 200,000 tweets sorted 2,000 times.

**3. Optimal: k-way merge with a heap.** Since each list is sorted, take only what's needed. O(F + 10 log F) per feed.

**How to talk through it in an interview:** "Each user's tweets are naturally sorted by time. I need the top 10 across F sorted lists, which is merge k sorted lists. A heap of the head of each list gives me the newest overall; after popping, I push the next tweet from that author. So the feed is O(F + 10 log F), independent of how many tweets exist."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Post, follow, unfollow, feed | `Map<user, Tweet[]>` (oldest first), `Map<user, Set<followee>>`, a global `seq` counter. Self-follow is ignored; the user is always added to the author set at read time. |
| L2 | Fast feed | Max-heap of `{seq, list, index}`, one per author. Pop, then push `index − 1` from the same list. |
| L3 | Cursor paging, delete | The cursor is the `seq` of the last tweet returned. The next page starts with each list's newest tweet with `seq < cursor`, found by **binary search**. Delete marks the tweet as deleted; the merge skips it (lazy deletion). |

### Why not store the user in their own follow set?

It's tempting to make every user follow themselves at creation. But then `unfollow(u, u)` would remove them, and you need a special case anyway. Adding the user to the author set when building the feed is simpler and can't be broken by API calls.

### Why cursors instead of page numbers?

With "page 2 = skip 10", a new tweet posted between requests pushes everything down by one, so the user sees tweet #10 again on page 2. A cursor says "older than this point in time", which doesn't move when new tweets arrive. The test "new tweets posted between page requests" checks exactly this.

### How does the solution know there's another page?

It keeps merging past the limit until it finds one more **non-deleted** tweet. If it finds one, `nextCursor` is set; otherwise it's `null`. Checking `out.length === limit` alone would give a cursor that leads to an empty page.

### Why lazy deletion?

Removing a tweet from the middle of an author's array is O(n) and shifts indexes. Marking it `deleted` is O(1), and the merge just skips it. The cost: a feed made mostly of deleted tweets does extra pops. In production, deleted tweets are eventually compacted away.

## Solution

See [`solution/index.ts`](./solution/index.ts). The merge:

```ts
private collect(userId: number, limit: number, beforeSeq: number): FeedPage {
  const heap = new MaxHeap();
  const authors = new Set(this.following.get(userId) ?? []);
  authors.add(userId);
  for (const author of authors) {
    const list = this.tweetsByUser.get(author);
    if (!list || list.length === 0) continue;
    const index = lastBefore(list, beforeSeq);       // binary search; newest with seq < beforeSeq
    if (index >= 0) heap.push({ seq: list[index]!.seq, list, index });
  }

  const out: Tweet[] = [];
  let more = false;
  while (heap.size > 0) {
    const item = heap.pop()!;
    const tweet = item.list[item.index]!;
    if (!tweet.deleted) {
      if (out.length === limit) { more = true; break; } // one more exists: there is a next page
      out.push(tweet);
    }
    if (item.index > 0) heap.push({ seq: item.list[item.index - 1]!.seq, list: item.list, index: item.index - 1 });
  }
  return { tweetIds: out.map((t) => t.id), nextCursor: more ? out[out.length - 1]!.seq : null };
}
```

`getNewsFeed(u)` is `collect(u, 10, Infinity).tweetIds`.

## Complexity

F = number of followees, T_u = tweets by one author, k = page size (10 for the feed), D = deleted tweets skipped.

| Operation | Time | Space |
| --- | --- | --- |
| `postTweet`, `follow`, `unfollow`, `deleteTweet` | O(1) | O(1) per tweet or edge |
| `getNewsFeed` | O(F + (k + D) log F) | O(F) heap |
| `getFeed` with a cursor | O(F log T_u + (k + D) log F) | O(F) |

## Common mistakes

1. **Using the tweet id as the timestamp.** Ids are not ordered by time. Use a counter.
2. **Following yourself at creation**, then breaking when someone calls `unfollow(u, u)`.
3. **Collecting every followee tweet and sorting**, which is O(N log N) per call and fails the L2 test.
4. **Pushing every tweet of every followee into the heap**, which has the same cost as sorting. Push one per author and advance lazily.
5. **Offset pagination** ("skip 10"), which repeats or skips tweets when new ones arrive.
6. **Returning a non-null cursor when there's nothing left**, so the client makes one extra request that returns an empty page.
7. **Letting anyone delete any tweet.** Check the author.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| own tweets, newest first | The basic feed. |
| follow and unfollow | Unfollowed tweets disappear from the feed. |
| at most 10, ordered across users | The limit and interleaving across authors. |
| unknown users, self-follow, unfollowing a stranger | Edge cases (mistake 2). |
| one-way following, follow twice | Set semantics. |
| random operations vs brute force | 2,000 random operations checked against a simple global-list reference. |
| 2,000 feeds over 200,000 tweets | A sort per feed would be far too slow (mistakes 3 and 4). |
| old tweets don't crowd out a newer post | The heap compares across authors correctly. |
| ids don't decide order | Mistake 1. |
| re-following restores old tweets | The feed is computed at read time. |
| pages without gaps or repeats | Cursor correctness. |
| null cursor on the exact last page | Mistake 6, plus `RangeError` on a bad limit. |
| new tweets between page requests | The reason cursors exist (mistake 5). |
| delete permissions | Only the author, only once (mistake 7). |
| paging with deletes vs reference | Lazy deletion and paging together. |

## How to test

```bash
cd practice/dsa
npm test -- 143
npx vitest 143                  # watch mode
npx vitest run 143 -t "L2"      # one level
npm run test:solution -- 143
```

## Follow-up questions to expect

- **"How does the real Twitter do this?"** This solution is **fan-out on read** (pull): build the feed when it's requested. The opposite is **fan-out on write** (push): when someone tweets, append the tweet id to a precomputed timeline for each follower, often in Redis. Push makes reads O(1) but a celebrity with 100 million followers creates 100 million writes per tweet. Twitter has described using a hybrid: push for most accounts, pull for very high-follower accounts, merged at read time.
- **"The data doesn't fit on one machine."** Shard tweets by author id, so each author's list lives in one place. The feed request asks each relevant shard for its newest tweets after the cursor and merges the answers with the same heap. Shard the follow graph by follower id.
- **"Time ordering across servers?"** A single counter doesn't work across machines. Use ids that sort by time, like Twitter's Snowflake ids (a timestamp plus a machine id plus a sequence number), and accept that ordering within a few milliseconds across machines is approximate.
- **"Ranking instead of reverse-chronological order?"** Fetch a few hundred candidates with the same merge, score each with a model (engagement, relationship, freshness), and return the top k. The merge becomes candidate generation; ranking is a separate stage.
- **"Someone follows 5,000 accounts and refreshes constantly."** Cache their computed timeline for a short time, or switch them to fan-out on write. The F term in O(F + k log F) is the cost you're trying to avoid.
