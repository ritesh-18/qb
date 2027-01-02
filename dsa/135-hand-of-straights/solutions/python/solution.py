# L1/L2: greedy over sorted distinct values with a Counter. The smallest remaining
#        card must start a group, so c copies of v start c groups at once,
#        O(n + k log k + k * groupSize) time for k distinct values, O(k) space.
# L3: the same greedy, emitting c identical runs for each starting value.


def _validate(group_size):
    if (
        isinstance(group_size, bool)
        or not isinstance(group_size, (int, float))
        or group_size != int(group_size)
        or group_size < 1
    ):
        raise ValueError("groupSize must be an integer >= 1")
    return int(group_size)


def _split(hand, group_size):
    """Returns [(start, times), ...] for each batch of identical groups, or None."""
    group_size = _validate(group_size)
    if len(hand) % group_size:
        return None
    counts = Counter(hand)
    batches = []
    for v in sorted(counts):
        c = counts[v]
        if c == 0:
            continue
        for k in range(group_size):
            if counts.get(v + k, 0) < c:
                return None
            counts[v + k] -= c
        batches.append((v, c))
    return batches


def is_nstraight_hand(hand: List[int], group_size: float) -> bool:
    return _split(hand, group_size) is not None


def form_straights(hand: List[int], group_size: int) -> Optional[List[List[int]]]:
    batches = _split(hand, group_size)
    if batches is None:
        return None
    size = int(group_size)
    return [list(range(v, v + size)) for v, times in batches for _ in range(times)]
