// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.
export class Twitter {
    postTweet(userId, tweetId) {
        throw new Error('TODO');
    }
    getNewsFeed(userId) {
        throw new Error('TODO');
    }
    follow(followerId, followeeId) {
        throw new Error('TODO');
    }
    unfollow(followerId, followeeId) {
        throw new Error('TODO');
    }
    // L3
    getFeed(userId, limit, cursor = null) {
        throw new Error('TODO');
    }
    deleteTweet(userId, tweetId) {
        throw new Error('TODO');
    }
}
