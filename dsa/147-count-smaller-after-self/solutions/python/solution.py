# L1/L2: coordinate-compress the values, then walk right to left with a Fenwick tree that
#        holds the elements already seen (those to the right). Each answer is a prefix
#        sum over smaller ranks. O(n log n).
# L3: walk left to right. For each v, the earlier elements greater than 2v are
#     (elements seen) - (elements <= 2v), found with bisect plus a Fenwick prefix sum.
#     O(n log n).


class _Fenwick:
    """Point add and prefix sum over positions 1..n."""

    def __init__(self, n):
        self.n = n
        self.tree = [0] * (n + 1)

    def add(self, i, delta):
        tree, n = self.tree, self.n
        while i <= n:
            tree[i] += delta
            i += i & -i

    def prefix(self, i):
        """Sum of positions 1..i."""
        tree, s = self.tree, 0
        while i > 0:
            s += tree[i]
            i -= i & -i
        return s


def count_smaller(nums: List[int]) -> List[int]:
    values = sorted(set(nums))
    rank = {v: i + 1 for i, v in enumerate(values)}
    bit = _Fenwick(len(values))
    out = [0] * len(nums)
    for i in range(len(nums) - 1, -1, -1):  # the tree holds exactly nums[i+1:]
        r = rank[nums[i]]
        out[i] = bit.prefix(r - 1)  # strictly smaller
        bit.add(r, 1)
    return out


def reverse_pairs(nums: List[int]) -> int:
    values = sorted(set(nums))
    bit = _Fenwick(len(values))
    count = 0
    for seen, v in enumerate(nums):
        count += seen - bit.prefix(bisect_right(values, 2 * v))  # earlier x with x > 2v
        bit.add(bisect_left(values, v) + 1, 1)
    return count
