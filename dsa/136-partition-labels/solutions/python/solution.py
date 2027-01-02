# L1/L2: record each character's last index, then sweep extending the current piece
#        to the furthest last occurrence seen, O(n) time, O(alphabet) space.
# L3: one pass with no lookahead: a stack of (start, size) pieces; a repeated
#     character merges every piece after its first occurrence, amortized O(n) time.


def partition_labels(s: str) -> List[int]:
    last = {c: i for i, c in enumerate(s)}
    sizes = []
    start = end = 0
    for i, c in enumerate(s):
        end = max(end, last[c])
        if i == end:
            sizes.append(end - start + 1)
            start = i + 1
    return sizes


def partition_labels_stream(chars: Iterable[str]) -> List[int]:
    first = {}  # character -> position of its first occurrence
    starts = []  # start position of each piece on the stack
    sizes = []
    for i, c in enumerate(chars):
        if not isinstance(c, str) or len(c) != 1:
            raise ValueError("each item must be a single character")
        f = first.get(c)
        if f is None:
            first[c] = i
            starts.append(i)
            sizes.append(1)
        else:
            merged = 1
            while starts[-1] > f:  # these pieces all join the one holding f
                starts.pop()
                merged += sizes.pop()
            sizes[-1] += merged
    return sizes
