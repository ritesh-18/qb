export interface FeedPage {
  tweetIds: number[];
  nextCursor: number | null;
}

interface Tweet {
  id: number;
  seq: number; // global post order: bigger = newer
  author: number;
  deleted: boolean;
}

interface HeapItem {
  seq: number;
  list: Tweet[];
  index: number; // position in `list` of the tweet this item represents
}

/** Max-heap on `seq`. Small and dependency-free. */
class MaxHeap {
  private readonly a: HeapItem[] = [];
  get size(): number {
    return this.a.length;
  }
  push(item: HeapItem): void {
    const a = this.a;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p]!.seq >= a[i]!.seq) break;
      [a[p], a[i]] = [a[i]!, a[p]!];
      i = p;
    }
  }
  pop(): HeapItem | undefined {
    const a = this.a;
    if (a.length === 0) return undefined;
    const top = a[0]!;
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l]!.seq > a[m]!.seq) m = l;
        if (r < a.length && a[r]!.seq > a[m]!.seq) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i]!, a[m]!];
        i = m;
      }
    }
    return top;
  }
}

export class Twitter {
  private seq = 0;
  private readonly tweetsByUser = new Map<number, Tweet[]>(); // oldest first
  private readonly following = new Map<number, Set<number>>();
  private readonly tweetById = new Map<number, Tweet>();

  postTweet(userId: number, tweetId: number): void {
    const tweet: Tweet = { id: tweetId, seq: ++this.seq, author: userId, deleted: false };
    let list = this.tweetsByUser.get(userId);
    if (!list) {
      list = [];
      this.tweetsByUser.set(userId, list);
    }
    list.push(tweet);
    this.tweetById.set(tweetId, tweet);
  }

  getNewsFeed(userId: number): number[] {
    return this.collect(userId, 10, Infinity).tweetIds;
  }

  follow(followerId: number, followeeId: number): void {
    if (followerId === followeeId) return;
    let set = this.following.get(followerId);
    if (!set) {
      set = new Set();
      this.following.set(followerId, set);
    }
    set.add(followeeId);
  }

  unfollow(followerId: number, followeeId: number): void {
    this.following.get(followerId)?.delete(followeeId);
  }

  // L3
  getFeed(userId: number, limit: number, cursor: number | null = null): FeedPage {
    if (!Number.isInteger(limit) || limit < 1) throw new RangeError('limit must be a positive integer');
    return this.collect(userId, limit, cursor ?? Infinity);
  }

  deleteTweet(userId: number, tweetId: number): boolean {
    const t = this.tweetById.get(tweetId);
    if (!t || t.deleted || t.author !== userId) return false;
    t.deleted = true; // lazy: skipped when the feed is merged
    this.tweetById.delete(tweetId);
    return true;
  }

  /**
   * k-way merge of the authors' tweet lists, newest first, starting below `beforeSeq`.
   * The heap holds at most one entry per author.
   */
  private collect(userId: number, limit: number, beforeSeq: number): FeedPage {
    const heap = new MaxHeap();
    const authors = new Set(this.following.get(userId) ?? []);
    authors.add(userId);
    for (const author of authors) {
      const list = this.tweetsByUser.get(author);
      if (!list || list.length === 0) continue;
      const index = lastBefore(list, beforeSeq);
      if (index >= 0) heap.push({ seq: list[index]!.seq, list, index });
    }

    const out: Tweet[] = [];
    let more = false;
    while (heap.size > 0) {
      const item = heap.pop()!;
      const tweet = item.list[item.index]!;
      if (!tweet.deleted) {
        if (out.length === limit) {
          more = true; // there is at least one more tweet after this page
          break;
        }
        out.push(tweet);
      }
      if (item.index > 0) {
        const next = item.index - 1;
        heap.push({ seq: item.list[next]!.seq, list: item.list, index: next });
      }
    }
    return {
      tweetIds: out.map((t) => t.id),
      nextCursor: more ? out[out.length - 1]!.seq : null,
    };
  }
}

/** Index of the newest tweet with seq < beforeSeq, or -1. Lists are sorted by seq. */
function lastBefore(list: Tweet[], beforeSeq: number): number {
  let lo = 0;
  let hi = list.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid]!.seq < beforeSeq) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}
