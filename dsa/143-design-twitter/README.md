# 143 · Design Twitter (feed)

**Topic:** heap + design · **Asked at:** Amazon, Twitter/X, Meta, LinkedIn, Microsoft

Build a tiny in-memory Twitter: users post tweets, follow each other, and read a **news feed** of the 10 most recent tweets from themselves and the people they follow. The interesting part is building the feed quickly when a user follows many people who've posted a lot. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 143                  # your code
npm run test:solution -- 143     # the reference solution
```

**Input:** user ids and tweet ids are integers. Tweet ids are unique, but they say nothing about time: order is the order in which `postTweet` was called.

**Constraints:** up to about 200,000 tweets and 1,000 followees per user. `getNewsFeed` may be called thousands of times.

---

## L1 · Post, follow, unfollow, read the feed

```ts
const tw = new Twitter();
tw.postTweet(1, 5);
tw.getNewsFeed(1);   // [5]
tw.follow(1, 2);
tw.postTweet(2, 6);
tw.getNewsFeed(1);   // [6, 5]: newest first
tw.unfollow(1, 2);
tw.getNewsFeed(1);   // [5]
```

```ts
class Twitter {
  postTweet(userId: number, tweetId: number): void;
  getNewsFeed(userId: number): number[];   // up to 10 tweet ids, newest first
  follow(followerId: number, followeeId: number): void;
  unfollow(followerId: number, followeeId: number): void;
}
```

- The feed contains tweets by the user and by everyone they follow **right now**. After an unfollow, that person's tweets disappear; after a re-follow, they come back, including old ones.
- Following is one-way. Following someone twice is the same as once.
- A user always sees their own tweets. `follow(u, u)` and `unfollow(u, u)` do nothing.
- Unknown users have an empty feed. Unfollowing someone you don't follow is not an error.

## L2 · Build the feed with a heap

- Each user's tweets are already in time order. The feed is the first 10 items of a **merge** of those sorted lists.
- Don't collect and sort every tweet of every followee. Keep a max-heap with one entry per followee (their newest unread tweet), pop 10 times, and push the next tweet from the same list after each pop.
- The test has one user following 1,000 people with 200 tweets each (200,000 tweets) and asks for the feed 2,000 times in under 1.5 seconds. Sorting all 200,000 tweets on each call would take well over a minute.

## L3 · Pagination and delete

```ts
interface FeedPage { tweetIds: number[]; nextCursor: number | null }

getFeed(userId: number, limit: number, cursor?: number | null): FeedPage;
deleteTweet(userId: number, tweetId: number): boolean;
```

- `getFeed(user, limit)` returns the newest `limit` tweets and a `nextCursor`. Passing that cursor back returns the next `limit` older tweets, and so on. The cursor is an opaque number: callers shouldn't interpret it.
- `nextCursor` is `null` when there are no more tweets after this page (including when the page is exactly the last one).
- Tweets posted **after** you started paging must not shift later pages. Page 2 continues exactly where page 1 stopped. That's why the cursor must point to a position in time, not an offset like "skip 10".
- `limit` must be a positive integer, or `getFeed` throws a `RangeError`.
- `deleteTweet(user, tweetId)` removes the tweet from every feed and returns `true`, but only if `user` wrote it and it hasn't already been deleted. Otherwise it returns `false`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
