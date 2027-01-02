# L1/L2 k_closest: heapq.nsmallest keeps a bounded heap of size k, O(n log k), and is stable,
# so equal distances keep their original order. Squared distances avoid floating point.
# L3 KClosestTracker: a max-heap (negated keys) of the k best (dist, arrival) entries; its top
# is the worst kept point and is replaced when something closer arrives. O(log k) per add,
# closest() sorts a copy, O(k log k), with no side effects.
from heapq import heapreplace


def _is_int(x) -> bool:
    return not isinstance(x, bool) and (isinstance(x, int) or (isinstance(x, float) and x.is_integer()))


def k_closest(points: List[List[int]], k: float) -> List[List[int]]:
    if not _is_int(k) or k < 0 or k > len(points):
        raise ValueError(f'k must be an integer from 0 to {len(points)}')
    return heapq.nsmallest(int(k), points, key=lambda p: p[0] * p[0] + p[1] * p[1])


class KClosestTracker:
    def __init__(self, k: int, origin: List[int] = [0, 0]):
        if not _is_int(k) or k < 0:
            raise ValueError('k must be an integer >= 0')
        self._k = int(k)
        self._ox, self._oy = origin[0], origin[1]
        self._heap: List[Tuple[int, int, List[int]]] = []  # (-dist, -arrival, point)
        self._arrivals = 0

    def add(self, p: List[int]) -> None:
        dx, dy = p[0] - self._ox, p[1] - self._oy
        entry = (-(dx * dx + dy * dy), -self._arrivals, p)
        self._arrivals += 1
        if self._k == 0:
            return
        if len(self._heap) < self._k:
            heappush(self._heap, entry)
        elif entry[:2] > self._heap[0][:2]:  # closer (or as close and earlier) than the worst kept
            heapreplace(self._heap, entry)

    def closest(self) -> List[List[int]]:
        return [list(p) for _, _, p in sorted(self._heap, key=lambda e: (-e[0], -e[1]))]
