import { describe, it, expect } from 'vitest';
import { Twitter } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute-force reference: one global list of tweets, filtered and sliced on every read.
class BruteTwitter {
  tweets: { user: number; id: number; deleted: boolean }[] = [];
  follows = new Map<number, Set<number>>();
  post(u: number, id: number) { this.tweets.push({ user: u, id, deleted: false }); }
  follow(a: number, b: number) {
    if (a === b) return;
    if (!this.follows.has(a)) this.follows.set(a, new Set());
    this.follows.get(a)!.add(b);
  }
  unfollow(a: number, b: number) { this.follows.get(a)?.delete(b); }
  feed(u: number, n = 10) {
    const f = this.follows.get(u) ?? new Set<number>();
    const out: number[] = [];
    for (let i = this.tweets.length - 1; i >= 0 && out.length < n; i--) {
      const t = this.tweets[i]!;
      if (!t.deleted && (t.user === u || f.has(t.user))) out.push(t.id);
    }
    return out;
  }
}

describe('L1 · post, follow, unfollow, news feed', () => {
  it('shows a user their own tweets, newest first', () => {
    const tw = new Twitter();
    tw.postTweet(1, 5);
    tw.postTweet(1, 3);
    expect(tw.getNewsFeed(1)).toEqual([3, 5]);
  });

  it('follow adds the followee tweets; unfollow removes them', () => {
    const tw = new Twitter();
    tw.postTweet(1, 5);
    tw.follow(1, 2);
    tw.postTweet(2, 6);
    expect(tw.getNewsFeed(1)).toEqual([6, 5]);
    tw.unfollow(1, 2);
    expect(tw.getNewsFeed(1)).toEqual([5]);
  });

  it('returns at most 10 tweets, ordered by posting time across users', () => {
    const tw = new Twitter();
    tw.follow(1, 2);
    for (let i = 0; i < 15; i++) tw.postTweet(i % 2 === 0 ? 1 : 2, 100 + i);
    expect(tw.getNewsFeed(1)).toEqual([114, 113, 112, 111, 110, 109, 108, 107, 106, 105]);
    expect(tw.getNewsFeed(2)).toEqual([113, 111, 109, 107, 105, 103, 101]);
  });

  it('handles unknown users, self-follow and unfollowing a stranger', () => {
    const tw = new Twitter();
    expect(tw.getNewsFeed(42)).toEqual([]);
    tw.postTweet(1, 7);
    tw.follow(1, 1); // no-op
    tw.unfollow(1, 1); // still sees own tweets
    tw.unfollow(1, 99); // never followed: no error
    expect(tw.getNewsFeed(1)).toEqual([7]);
  });

  it('following is one-way and following twice changes nothing', () => {
    const tw = new Twitter();
    tw.follow(1, 2);
    tw.follow(1, 2);
    tw.postTweet(1, 10);
    tw.postTweet(2, 20);
    expect(tw.getNewsFeed(1)).toEqual([20, 10]);
    expect(tw.getNewsFeed(2)).toEqual([20]);
  });

  it('agrees with a brute-force reference on random operations', () => {
    const rand = mulberry32(143);
    const tw = new Twitter();
    const ref = new BruteTwitter();
    let id = 0;
    for (let step = 0; step < 2000; step++) {
      const u = Math.floor(rand() * 8);
      const v = Math.floor(rand() * 8);
      const op = rand();
      if (op < 0.5) {
        tw.postTweet(u, id);
        ref.post(u, id);
        id++;
      } else if (op < 0.7) {
        tw.follow(u, v);
        ref.follow(u, v);
      } else if (op < 0.8) {
        tw.unfollow(u, v);
        ref.unfollow(u, v);
      } else {
        expect(tw.getNewsFeed(u)).toEqual(ref.feed(u));
      }
    }
  });
});

describe('L2 · k-way merge with a heap', () => {
  it('2,000 feeds over 1,000 followees with 200,000 tweets finish quickly', () => {
    const tw = new Twitter();
    for (let u = 1; u <= 1000; u++) tw.follow(0, u);
    let id = 0;
    for (let round = 0; round < 200; round++) for (let u = 1; u <= 1000; u++) tw.postTweet(u, id++);
    const start = performance.now();
    let feed: number[] = [];
    for (let i = 0; i < 2000; i++) feed = tw.getNewsFeed(0);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(feed).toEqual([199_999, 199_998, 199_997, 199_996, 199_995, 199_994, 199_993, 199_992, 199_991, 199_990]);
  });

  it('a followee with many old tweets does not crowd out a newer post', () => {
    const tw = new Twitter();
    tw.follow(1, 2);
    tw.follow(1, 3);
    for (let i = 0; i < 1000; i++) tw.postTweet(2, i);
    tw.postTweet(3, 5000);
    expect(tw.getNewsFeed(1)[0]).toBe(5000);
    expect(tw.getNewsFeed(1).slice(1)).toEqual([999, 998, 997, 996, 995, 994, 993, 992, 991]);
  });

  it('tweet ids do not decide order: posting time does', () => {
    const tw = new Twitter();
    tw.postTweet(1, 900);
    tw.postTweet(1, 2);
    tw.postTweet(1, 50);
    expect(tw.getNewsFeed(1)).toEqual([50, 2, 900]);
  });

  it('re-following restores old tweets in the right order', () => {
    const tw = new Twitter();
    tw.postTweet(2, 1);
    tw.postTweet(1, 2);
    tw.postTweet(2, 3);
    tw.follow(1, 2);
    tw.unfollow(1, 2);
    tw.follow(1, 2);
    expect(tw.getNewsFeed(1)).toEqual([3, 2, 1]);
  });
});

describe('L3 · cursor pagination and delete', () => {
  it('pages through the whole feed without gaps or repeats', () => {
    const tw = new Twitter();
    tw.follow(1, 2);
    for (let i = 0; i < 7; i++) tw.postTweet(i % 2 ? 1 : 2, i);
    const p1 = tw.getFeed(1, 3);
    expect(p1.tweetIds).toEqual([6, 5, 4]);
    expect(p1.nextCursor).not.toBeNull();
    const p2 = tw.getFeed(1, 3, p1.nextCursor);
    expect(p2.tweetIds).toEqual([3, 2, 1]);
    const p3 = tw.getFeed(1, 3, p2.nextCursor);
    expect(p3).toEqual({ tweetIds: [0], nextCursor: null });
  });

  it('nextCursor is null when the page is exactly the last one', () => {
    const tw = new Twitter();
    tw.postTweet(1, 1);
    tw.postTweet(1, 2);
    expect(tw.getFeed(1, 2)).toEqual({ tweetIds: [2, 1], nextCursor: null });
    expect(tw.getFeed(9, 5)).toEqual({ tweetIds: [], nextCursor: null });
    expect(() => tw.getFeed(1, 0)).toThrow(RangeError);
  });

  it('new tweets posted between page requests do not shift later pages', () => {
    const tw = new Twitter();
    for (let i = 0; i < 6; i++) tw.postTweet(1, i);
    const p1 = tw.getFeed(1, 2);
    expect(p1.tweetIds).toEqual([5, 4]);
    tw.postTweet(1, 100);
    tw.postTweet(1, 101);
    expect(tw.getFeed(1, 2, p1.nextCursor).tweetIds).toEqual([3, 2]);
    expect(tw.getNewsFeed(1).slice(0, 2)).toEqual([101, 100]);
  });

  it('deleteTweet hides a tweet; only its author can delete it', () => {
    const tw = new Twitter();
    tw.follow(1, 2);
    tw.postTweet(2, 10);
    tw.postTweet(2, 11);
    expect(tw.deleteTweet(1, 11)).toBe(false); // not the author
    expect(tw.deleteTweet(2, 11)).toBe(true);
    expect(tw.deleteTweet(2, 11)).toBe(false); // already gone
    expect(tw.deleteTweet(2, 999)).toBe(false); // never existed
    expect(tw.getNewsFeed(1)).toEqual([10]);
  });

  it('pagination with deletes matches the reference', () => {
    const rand = mulberry32(31);
    const tw = new Twitter();
    const ref = new BruteTwitter();
    for (let u = 1; u < 5; u++) {
      tw.follow(0, u);
      ref.follow(0, u);
    }
    for (let id = 0; id < 300; id++) {
      const u = Math.floor(rand() * 5);
      tw.postTweet(u, id);
      ref.post(u, id);
    }
    for (let k = 0; k < 80; k++) {
      const t = ref.tweets[Math.floor(rand() * ref.tweets.length)]!;
      expect(tw.deleteTweet(t.user, t.id)).toBe(!t.deleted);
      t.deleted = true;
    }
    const all: number[] = [];
    let cursor: number | null = null;
    do {
      const page = tw.getFeed(0, 7, cursor);
      all.push(...page.tweetIds);
      cursor = page.nextCursor;
    } while (cursor !== null);
    expect(all).toEqual(ref.feed(0, Infinity));
  });
});
