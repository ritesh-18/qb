# L1/L2: a min-heap holding the current head of each list (at most k entries) -- O(N log k).
# L3: the same heap over iterators; a stream is advanced only after its value is yielded, so
#     infinite streams work -- O(log k) per value. Equal values come out in stream order.


def merge_klists(lists: List[Optional['ListNode']]) -> Optional['ListNode']:
    # (value, list index, node): the index breaks ties, so nodes are never compared
    heap = [(head.val, i, head) for i, head in enumerate(lists) if head]
    heapify(heap)
    dummy = tail = ListNode()
    while heap:
        _, i, node = heappop(heap)
        tail.next = node
        tail = node
        if node.next:
            heappush(heap, (node.next.val, i, node.next))
    tail.next = None
    return dummy.next


_DONE = object()  # sentinel: the stream is exhausted


def merge_sorted_streams(streams: List[Iterable[int]]) -> Iterator[int]:
    heap = []
    for i, stream in enumerate(streams):
        it = iter(stream)
        first = next(it, _DONE)
        if first is not _DONE:
            heap.append((first, i, it))
    heapify(heap)
    while heap:
        value, i, it = heap[0]
        yield value
        nxt = next(it, _DONE)
        if nxt is _DONE:
            heappop(heap)
        else:
            heapreplace(heap, (nxt, i, it))

