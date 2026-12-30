// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// L3
export interface FeedPage {
  tweetIds: number[];
  nextCursor: number | null;
}

export class Twitter {
  postTweet(userId: number, tweetId: number): void {
    throw new Error('TODO');
  }

  getNewsFeed(userId: number): number[] {
    throw new Error('TODO');
  }

  follow(followerId: number, followeeId: number): void {
    throw new Error('TODO');
  }

  unfollow(followerId: number, followeeId: number): void {
    throw new Error('TODO');
  }

  // L3
  getFeed(userId: number, limit: number, cursor: number | null = null): FeedPage {
    throw new Error('TODO');
  }

  deleteTweet(userId: number, tweetId: number): boolean {
    throw new Error('TODO');
  }
}
