# L1/L2: monotonic deque of indices with decreasing values; the head is the window max -- O(n).
# L3 stream: the same deque over (position, value) pairs; push amortised O(1), O(k) memory.
# L3 limit: variable window with a max-deque and a min-deque -- O(n).


def _check_k(k) -> None:
    if not float(k).is_integer() or k < 1:
        raise ValueError("k must be a positive integer")


def max_sliding_window(nums: List[int], k: float) -> List[int]:
    _check_k(k)
    k = int(k)
    if k > len(nums):
        return []
    dq = deque()  # indices; their values strictly decrease from head to tail
    out = []
    for i, x in enumerate(nums):
        while dq and nums[dq[-1]] <= x:  # smaller values to the left can never be a max again
            dq.pop()
        dq.append(i)
        if dq[0] <= i - k:
            dq.popleft()
        if i >= k - 1:
            out.append(nums[dq[0]])
    return out


class SlidingWindowMax:
    def __init__(self, k: float):
        _check_k(k)
        self.k = int(k)
        self.count = 0
        self.dq = deque()  # (position, value), values strictly decreasing

    def push(self, x: int) -> int:
        while self.dq and self.dq[-1][1] <= x:
            self.dq.pop()
        self.dq.append((self.count, x))
        self.count += 1
        if self.dq[0][0] < self.count - self.k:
            self.dq.popleft()
        return self.dq[0][1]

    def max(self) -> Optional[int]:
        return self.dq[0][1] if self.dq else None


def longest_subarray_within_limit(nums: List[int], limit: int) -> int:
    if not isinstance(limit, (int, float)) or isinstance(limit, bool) or limit != limit or limit < 0:
        raise ValueError("limit must be a non-negative number")
    max_dq, min_dq = deque(), deque()  # indices; values decreasing / increasing
    left = best = 0
    for right, x in enumerate(nums):
        while max_dq and nums[max_dq[-1]] <= x:
            max_dq.pop()
        max_dq.append(right)
        while min_dq and nums[min_dq[-1]] >= x:
            min_dq.pop()
        min_dq.append(right)
        while nums[max_dq[0]] - nums[min_dq[0]] > limit:
            left += 1
            if max_dq[0] < left:
                max_dq.popleft()
            if min_dq[0] < left:
                min_dq.popleft()
        best = max(best, right - left + 1)
    return best
