# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class Twitter:  # L1, L2, L3
    def __init__(self):
        pass

    def post_tweet(self, user_id: int, tweet_id: int) -> None:
        raise NotImplementedError

    def get_news_feed(self, user_id: int) -> List[int]:
        raise NotImplementedError

    def follow(self, follower_id: int, followee_id: int) -> None:
        raise NotImplementedError

    def unfollow(self, follower_id: int, followee_id: int) -> None:
        raise NotImplementedError

    def get_feed(self, user_id: int, limit: int, cursor: Optional[int] = None) -> dict:
        """Returns FeedPage = {'tweetIds': List[int], 'nextCursor': Optional[int]}
        """
        raise NotImplementedError

    def delete_tweet(self, user_id: int, tweet_id: int) -> bool:
        raise NotImplementedError
