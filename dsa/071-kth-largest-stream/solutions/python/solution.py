# L1/L2 KthLargest: a min-heap holding the k largest values seen so far; its top is the answer.
# A value smaller than the top can never matter again, so it is dropped. O(log k) per add.
# L3 KthLargestWithRemove: removals can bring a dropped value back, so keep every value in a
# sorted list and use binary search. O(log n) search + O(n) list shift per add/remove.
from heapq import heapreplace


def _check_k(k) -> None:
    if isinstance(k, bool) or not isinstance(k, (int, float)) or k != k or k in (math.inf, -math.inf) \
            or k != int(k) or k < 1:
        raise ValueError('k must be a positive integer')


class KthLargest:
    def __init__(self, k: float, nums: List[int] = None):
        _check_k(k)
        self._k = int(k)
        self._heap: List[int] = []
        for n in nums or []:
            self.add(n)

    def add(self, val: int) -> Optional[int]:
        heap = self._heap
        if len(heap) < self._k:
            heappush(heap, val)
        elif val > heap[0]:
            heapreplace(heap, val)
        return heap[0] if len(heap) == self._k else None


class KthLargestWithRemove:
    def __init__(self, k: int, nums: List[int] = None):
        _check_k(k)
        self._k = int(k)
        self._sorted = sorted(nums or [])  # ascending

    @property
    def size(self) -> int:
        return len(self._sorted)

    def add(self, val: int) -> None:
        insort(self._sorted, val)

    def remove(self, val: int) -> bool:
        i = bisect_left(self._sorted, val)
        if i == len(self._sorted) or self._sorted[i] != val:
            return False
        del self._sorted[i]
        return True

    def kth(self) -> Optional[int]:
        n = len(self._sorted)
        return None if n < self._k else self._sorted[n - self._k]
