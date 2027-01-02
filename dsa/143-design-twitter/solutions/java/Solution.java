// L1, L2: each user keeps their tweets oldest-first with a global sequence number; a feed is a k-way
//         merge of the followed authors' lists with a max-heap holding one entry per author:
//         O(F log F + limit log F) per feed for F authors.
// L3: cursor pagination starts each author's list below the cursor (binary search); deletes are
//     lazy flags skipped during the merge.
import java.util.*;

class Twitter {
    private static final class Tweet {
        final int id, seq, author;
        boolean deleted;

        Tweet(int id, int seq, int author) {
            this.id = id;
            this.seq = seq;
            this.author = author;
        }
    }

    private int seq = 0;
    private final Map<Integer, List<Tweet>> tweetsByUser = new HashMap<>(); // oldest first
    private final Map<Integer, Set<Integer>> following = new HashMap<>();
    private final Map<Integer, Tweet> tweetById = new HashMap<>();

    public Twitter() {
    }

    public void postTweet(int userId, int tweetId) {
        Tweet tweet = new Tweet(tweetId, ++seq, userId);
        tweetsByUser.computeIfAbsent(userId, k -> new ArrayList<>()).add(tweet);
        tweetById.put(tweetId, tweet);
    }

    public int[] getNewsFeed(int userId) {
        return collect(userId, 10, Integer.MAX_VALUE).tweetIds;
    }

    public void follow(int followerId, int followeeId) {
        if (followerId == followeeId) return;
        following.computeIfAbsent(followerId, k -> new HashSet<>()).add(followeeId);
    }

    public void unfollow(int followerId, int followeeId) {
        Set<Integer> set = following.get(followerId);
        if (set != null) set.remove(followeeId);
    }

    public FeedPage getFeed(int userId, int limit, Integer cursor) {
        if (limit < 1) throw new IllegalArgumentException("limit must be a positive integer");
        return collect(userId, limit, cursor == null ? Integer.MAX_VALUE : cursor);
    }

    public boolean deleteTweet(int userId, int tweetId) {
        Tweet t = tweetById.get(tweetId);
        if (t == null || t.deleted || t.author != userId) return false;
        t.deleted = true; // lazy: skipped when the feed is merged
        tweetById.remove(tweetId);
        return true;
    }

    /** k-way merge of the authors' tweet lists, newest first, starting below beforeSeq. */
    private FeedPage collect(int userId, int limit, int beforeSeq) {
        // heap entries: {seq, author, index into that author's list}
        PriorityQueue<int[]> heap = new PriorityQueue<>((a, b) -> Integer.compare(b[0], a[0]));
        Set<Integer> authors = new HashSet<>(following.getOrDefault(userId, Set.of()));
        authors.add(userId);
        for (int author : authors) {
            List<Tweet> list = tweetsByUser.get(author);
            if (list == null) continue;
            int index = lastBefore(list, beforeSeq);
            if (index >= 0) heap.add(new int[] {list.get(index).seq, author, index});
        }
        List<Tweet> out = new ArrayList<>();
        boolean more = false;
        while (!heap.isEmpty()) {
            int[] item = heap.poll();
            List<Tweet> list = tweetsByUser.get(item[1]);
            Tweet tweet = list.get(item[2]);
            if (!tweet.deleted) {
                if (out.size() == limit) {
                    more = true; // at least one more tweet after this page
                    break;
                }
                out.add(tweet);
            }
            if (item[2] > 0) heap.add(new int[] {list.get(item[2] - 1).seq, item[1], item[2] - 1});
        }
        int[] ids = new int[out.size()];
        for (int i = 0; i < ids.length; i++) ids[i] = out.get(i).id;
        return new FeedPage(ids, more ? out.get(out.size() - 1).seq : null);
    }

    /** Index of the newest tweet with seq < beforeSeq, or -1. Lists are sorted by seq. */
    private static int lastBefore(List<Tweet> list, int beforeSeq) {
        int lo = 0, hi = list.size() - 1, ans = -1;
        while (lo <= hi) {
            int mid = (lo + hi) >>> 1;
            if (list.get(mid).seq < beforeSeq) {
                ans = mid;
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }
        return ans;
    }
}
