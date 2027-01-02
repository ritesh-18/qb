# L1/L2 least_interval: the most frequent label(s) fix the shape:
#   A _ _ A _ _ A        (max_count - 1) blocks of (n + 1) slots,
#   A B _ A B _ A B      plus one final slot per label tied for the max count.
# If other tasks can fill every gap there is no idle at all, so the answer is
# max(len(tasks), (max_count - 1) * (n + 1) + num_max). O(len(tasks)).
# L3 schedule: greedy; each slot runs the available label with the most runs left (ties by
# label), labels that just ran wait in a FIFO until their cooldown ends. O(T log L) plus idle slots.


def _check_n(n) -> None:
    if isinstance(n, bool) or not isinstance(n, (int, float)) or \
            (isinstance(n, float) and not n.is_integer()) or n < 0:
        raise ValueError('n must be an integer >= 0')


def least_interval(tasks: List[str], n: float) -> int:
    _check_n(n)
    if not tasks:
        return 0
    counts = Counter(tasks).values()
    max_count = max(counts)
    num_max = sum(1 for c in counts if c == max_count)
    return max(len(tasks), (max_count - 1) * (int(n) + 1) + num_max)


def schedule(tasks: List[str], n: int) -> List[Optional[str]]:
    _check_n(n)
    n = int(n)
    heap = [(-left, label) for label, left in Counter(tasks).items()]
    heapify(heap)
    cooling: deque = deque()  # (ready_at, -left, label), ready times are increasing
    out: List[Optional[str]] = []
    time = 0
    while heap or cooling:
        while cooling and cooling[0][0] <= time:
            _, neg_left, label = cooling.popleft()
            heappush(heap, (neg_left, label))
        if heap:
            neg_left, label = heappop(heap)
            out.append(label)
            if neg_left < -1:
                cooling.append((time + n + 1, neg_left + 1, label))
        else:
            out.append(None)
        time += 1
    return out
