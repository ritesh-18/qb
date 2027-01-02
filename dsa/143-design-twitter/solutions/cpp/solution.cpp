// 143 · Design Twitter
// Each user's tweets are kept oldest-first with a global sequence number. A feed is a k-way
// merge of the followed users' lists with a max-heap holding one entry per author, so a page
// of `limit` tweets costs O((F + limit) log F). Deletion is lazy (skipped during the merge).
// L3 getFeed pages with a cursor: the sequence number of the last tweet returned.

class Twitter {
    struct Tweet {
        int id, seq, author;
        bool deleted = false;
    };
    int seq = 0;
    vector<Tweet> tweets;                             // all tweets, in post order
    unordered_map<int, vector<int>> tweetsByUser;     // indexes into `tweets`, oldest first
    unordered_map<int, unordered_set<int>> following;
    unordered_map<int, int> tweetById;                // live tweets only

    FeedPage collect(int userId, int limit, long long beforeSeq) {
        // (seq, author list, position in that list)
        using Item = tuple<int, const vector<int>*, int>;
        priority_queue<Item> heap;
        unordered_set<int> authors;
        if (auto f = following.find(userId); f != following.end()) authors = f->second;
        authors.insert(userId);
        for (int author : authors) {
            auto it = tweetsByUser.find(author);
            if (it == tweetsByUser.end()) continue;
            const vector<int>& list = it->second;
            // Newest tweet with seq < beforeSeq.
            int index = int(partition_point(list.begin(), list.end(),
                                            [&](int t) { return tweets[t].seq < beforeSeq; }) - list.begin()) - 1;
            if (index >= 0) heap.push({tweets[list[index]].seq, &list, index});
        }
        FeedPage page;
        int lastSeq = 0;
        bool more = false;
        while (!heap.empty()) {
            auto [s, list, index] = heap.top();
            heap.pop();
            const Tweet& t = tweets[(*list)[index]];
            if (!t.deleted) {
                if ((int)page.tweetIds.size() == limit) {
                    more = true;  // at least one more tweet after this page
                    break;
                }
                page.tweetIds.push_back(t.id);
                lastSeq = t.seq;
            }
            if (index > 0) heap.push({tweets[(*list)[index - 1]].seq, list, index - 1});
        }
        if (more) page.nextCursor = lastSeq;
        return page;
    }

public:
    Twitter() {}

    void postTweet(int userId, int tweetId) {
        tweets.push_back({tweetId, ++seq, userId});
        tweetsByUser[userId].push_back(tweets.size() - 1);
        tweetById[tweetId] = tweets.size() - 1;
    }

    vector<int> getNewsFeed(int userId) { return collect(userId, 10, LLONG_MAX).tweetIds; }

    void follow(int followerId, int followeeId) {
        if (followerId != followeeId) following[followerId].insert(followeeId);
    }

    void unfollow(int followerId, int followeeId) {
        if (auto it = following.find(followerId); it != following.end()) it->second.erase(followeeId);
    }

    FeedPage getFeed(int userId, int limit, optional<int>& cursor) {
        if (limit < 1) throw invalid_argument("limit must be a positive integer");
        return collect(userId, limit, cursor ? (long long)*cursor : LLONG_MAX);
    }

    bool deleteTweet(int userId, int tweetId) {
        auto it = tweetById.find(tweetId);
        if (it == tweetById.end() || tweets[it->second].author != userId) return false;
        tweets[it->second].deleted = true;  // lazy: skipped when feeds are merged
        tweetById.erase(it);
        return true;
    }
};
