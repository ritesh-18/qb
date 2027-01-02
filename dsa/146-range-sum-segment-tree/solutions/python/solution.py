# L1/L2: bottom-up segment tree. Leaves sit at tree[n..2n-1] and tree[i] = tree[2i] + tree[2i+1];
#        build O(n), point update and range sum O(log n).
# L3: bottom-up segment tree with lazy tags that are never pushed down. A range add touches
#     the O(log n) nodes that exactly cover the range: each gets its sum bumped and a tag
#     "every leaf below me got +delta" that its descendants don't see. Ancestors get
#     delta * (number of covered leaves). A range sum collects the covering nodes' sums
#     plus every tag above them times the number of queried leaves under that tag.
#     Both are O(log n).


def _check_range(n, left, right):
    for v in (left, right):
        if isinstance(v, bool) or not isinstance(v, (int, float)) or v != int(v):
            raise ValueError(f"invalid range [{left}, {right}] for length {n}")
    if left < 0 or right >= n or left > right:
        raise ValueError(f"invalid range [{left}, {right}] for length {n}")
    return int(left), int(right)


class NumArray:
    def __init__(self, nums: List[int]):
        n = self._n = len(nums)
        self._tree = tree = [0] * n + list(nums)
        for i in range(n - 1, 0, -1):
            tree[i] = tree[2 * i] + tree[2 * i + 1]

    @property
    def length(self) -> int:
        return self._n

    def update(self, index: int, val: int) -> None:
        index, _ = _check_range(self._n, index, index)
        tree = self._tree
        i = index + self._n
        tree[i] = val
        i >>= 1
        while i >= 1:
            tree[i] = tree[2 * i] + tree[2 * i + 1]
            i >>= 1

    def sum_range(self, left: int, right: int) -> int:
        left, right = _check_range(self._n, left, right)
        tree, total = self._tree, 0
        # Half-open [l, r): climb both ends, adding nodes that stick out of their parent's range.
        l, r = left + self._n, right + self._n + 1
        while l < r:
            if l & 1:
                total += tree[l]
                l += 1
            if r & 1:
                r -= 1
                total += tree[r]
            l >>= 1
            r >>= 1
        return total


class RangeAddSum:
    def __init__(self, nums: List[int]):
        self._n = n = len(nums)
        size = 1
        while size < n + 2:  # room for a sentinel leaf on each side
            size *= 2
        self._size = size  # leaf i lives at size + 1 + i; size and size + n + 1 are sentinels
        self._sum = s = [0] * (2 * size)
        self._tag = [0] * (2 * size)  # pending add for every leaf below, not yet in the children
        s[size + 1:size + 1 + n] = nums
        for i in range(size - 1, 0, -1):
            s[i] = s[2 * i] + s[2 * i + 1]

    def add_range(self, left: int, right: int, delta: int) -> None:
        left, right = _check_range(self._n, left, right)
        s, tag = self._sum, self._tag
        lo, hi = left + self._size, right + self._size + 2  # open interval (lo, hi) of leaves
        lc = rc = 0  # covered leaves under the current left / right node
        k = 1  # leaves under one node at this level
        while lo ^ hi ^ 1:  # until lo and hi are siblings
            if not lo & 1:  # lo is a left child: its right sibling is fully inside
                s[lo ^ 1] += delta * k
                tag[lo ^ 1] += delta
                lc += k
            if hi & 1:  # hi is a right child: its left sibling is fully inside
                s[hi ^ 1] += delta * k
                tag[hi ^ 1] += delta
                rc += k
            lo >>= 1
            hi >>= 1
            k <<= 1
            s[lo] += delta * lc  # parents hold the true sum of everything below
            s[hi] += delta * rc
        lc += rc
        lo >>= 1
        while lo:
            s[lo] += delta * lc
            lo >>= 1

    def sum_range(self, left: int, right: int) -> int:
        left, right = _check_range(self._n, left, right)
        s, tag = self._sum, self._tag
        lo, hi = left + self._size, right + self._size + 2
        lc = rc = 0
        k = 1
        total = 0
        while lo ^ hi ^ 1:
            if not lo & 1:
                total += s[lo ^ 1]
                lc += k
            if hi & 1:
                total += s[hi ^ 1]
                rc += k
            lo >>= 1
            hi >>= 1
            k <<= 1
            total += tag[lo] * lc + tag[hi] * rc  # adds the covered leaves got from above
        lc += rc
        lo >>= 1
        while lo:
            total += tag[lo] * lc
            lo >>= 1
        return total

    def get(self, index: int) -> int:
        return self.sum_range(index, index)
