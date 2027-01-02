// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class FeedPage { int[] tweetIds; Integer nextCursor; FeedPage(tweetIds, nextCursor) ... }
import java.util.*;


/**
 * L1, L2, L3.
 */
class Twitter {
    public Twitter() {
    }

    public void postTweet(int userId, int tweetId) {
        throw new UnsupportedOperationException("TODO");
    }

    public int[] getNewsFeed(int userId) {
        throw new UnsupportedOperationException("TODO");
    }

    public void follow(int followerId, int followeeId) {
        throw new UnsupportedOperationException("TODO");
    }

    public void unfollow(int followerId, int followeeId) {
        throw new UnsupportedOperationException("TODO");
    }

    public FeedPage getFeed(int userId, int limit, Integer cursor) {
        throw new UnsupportedOperationException("TODO");
    }

    public boolean deleteTweet(int userId, int tweetId) {
        throw new UnsupportedOperationException("TODO");
    }
}
