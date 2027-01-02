# L1: each user keeps their tweets oldest-first, stamped with a global sequence number;
#     a feed is the 10 newest tweets across the user and their followees.
# L2: k-way merge with a max-heap holding one cursor per author:
#     O(F + 10 log F) per feed, F = number of followees.
# L3: cursor = sequence number of the last tweet returned; each author's start point is
#     found by binary search, so pages are stable when new tweets arrive. Deletes are lazy
#     (the tweet is flagged and skipped during the merge).


class _Tweet:
    __slots__ = ("id", "seq", "author", "deleted")

    def __init__(self, tweet_id, seq, author):
        self.id = tweet_id
        self.seq = seq
        self.author = author
        self.deleted = False


class Twitter:
    def __init__(self):
        self._seq = 0
        self._tweets = defaultdict(list)  # user -> tweets, oldest first
        self._seqs = defaultdict(list)    # user -> their tweets' seq numbers, for bisect
        self._following = defaultdict(set)
        self._by_id = {}

    def post_tweet(self, user_id: int, tweet_id: int) -> None:
        self._seq += 1
        tweet = _Tweet(tweet_id, self._seq, user_id)
        self._tweets[user_id].append(tweet)
        self._seqs[user_id].append(self._seq)
        self._by_id[tweet_id] = tweet

    def get_news_feed(self, user_id: int) -> List[int]:
        return self._collect(user_id, 10, math.inf)["tweetIds"]

    def follow(self, follower_id: int, followee_id: int) -> None:
        if follower_id != followee_id:
            self._following[follower_id].add(followee_id)

    def unfollow(self, follower_id: int, followee_id: int) -> None:
        self._following[follower_id].discard(followee_id)

    def get_feed(self, user_id: int, limit: int, cursor: Optional[int] = None) -> dict:
        if isinstance(limit, bool) or not isinstance(limit, (int, float)) or limit != int(limit) or limit < 1:
            raise ValueError("limit must be a positive integer")
        return self._collect(user_id, int(limit), math.inf if cursor is None else cursor)

    def delete_tweet(self, user_id: int, tweet_id: int) -> bool:
        tweet = self._by_id.get(tweet_id)
        if tweet is None or tweet.deleted or tweet.author != user_id:
            return False
        tweet.deleted = True
        del self._by_id[tweet_id]
        return True

    def _collect(self, user_id, limit, before_seq):
        heap = []
        for author in self._following.get(user_id, set()) | {user_id}:
            seqs = self._seqs.get(author)
            if not seqs:
                continue
            i = bisect_left(seqs, before_seq) - 1  # newest tweet with seq < before_seq
            if i >= 0:
                heap.append((-seqs[i], i, author))
        heapify(heap)

        out, more = [], False
        while heap:
            _, i, author = heappop(heap)
            tweet = self._tweets[author][i]
            if not tweet.deleted:
                if len(out) == limit:
                    more = True  # at least one tweet beyond this page
                    break
                out.append(tweet)
            if i > 0:
                heappush(heap, (-self._seqs[author][i - 1], i - 1, author))
        return {
            "tweetIds": [t.id for t in out],
            "nextCursor": out[-1].seq if more else None,
        }
