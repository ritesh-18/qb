// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct FeedPage { vector<int> tweetIds; optional<int> nextCursor; };


// L1, L2, L3.
class Twitter {
public:
    Twitter() {
    }

    void postTweet(int userId, int tweetId) {
        throw logic_error("TODO");
    }

    vector<int> getNewsFeed(int userId) {
        throw logic_error("TODO");
    }

    void follow(int followerId, int followeeId) {
        throw logic_error("TODO");
    }

    void unfollow(int followerId, int followeeId) {
        throw logic_error("TODO");
    }

    FeedPage getFeed(int userId, int limit, optional<int>& cursor) {
        throw logic_error("TODO");
    }

    bool deleteTweet(int userId, int tweetId) {
        throw logic_error("TODO");
    }
};
