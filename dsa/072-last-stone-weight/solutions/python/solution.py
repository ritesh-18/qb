# L1/L2 last_stone_weight: max-heap (heapq on negated weights), built in O(n) with heapify;
# smash the two heaviest until at most one is left. O(n log n).
# L3 last_stone_weight_ii: every final weight is |sum(A) - sum(B)| for some split of the stones,
# so find the subset sum closest to total // 2 (0/1 knapsack over reachable sums, kept as the
# bits of one big int). O(n * total / 64).


def _check_stones(stones: List[float]) -> None:
    for s in stones:
        if isinstance(s, bool) or not isinstance(s, (int, float)) or s != s \
                or s in (math.inf, -math.inf) or s != int(s) or s < 1:
            raise ValueError(f'invalid stone weight: {s}')


def last_stone_weight(stones: List[float]) -> int:
    _check_stones(stones)
    heap = [-int(s) for s in stones]
    heapify(heap)
    while len(heap) > 1:
        y = -heappop(heap)
        x = -heappop(heap)
        if y != x:
            heappush(heap, x - y)
    return -heap[0] if heap else 0


def last_stone_weight_ii(stones: List[int]) -> int:
    _check_stones(stones)
    total = int(sum(stones))
    half = total // 2
    reachable = 1  # bit s set <=> subset sum s is reachable
    for s in stones:
        reachable |= reachable << int(s)
    reachable &= (1 << (half + 1)) - 1
    best = reachable.bit_length() - 1  # largest reachable sum <= half
    return total - 2 * best
