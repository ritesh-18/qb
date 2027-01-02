# L1/L2: bit-parallel LCS length (Allison-Dix / Hyyro). One big-int bitmask over the
#        shorter string, updated once per character of the longer one:
#        O(m * n / w) word operations, O(n) space.
# L3: suffix table t[i][j] = LCS of a[i:] and b[j:], then a forward greedy walk
#     (skip from `a` on ties) to rebuild the subsequence or the line diff, O(m * n).


def lcs_length(a: str, b: str) -> int:
    if len(b) > len(a):
        a, b = b, a
    n = len(b)
    if n == 0:
        return 0
    match = defaultdict(int)  # char -> bitmask of its positions in b
    for j, ch in enumerate(b):
        match[ch] |= 1 << j
    full = (1 << n) - 1
    s = full  # zero bits mark columns where the LCS grew
    for ch in a:
        m = match.get(ch)
        if m:
            u = s & m
            s = ((s + u) | (s - u)) & full
    return n - bin(s).count("1")


def _suffix_table(a, b):
    m, n = len(a), len(b)
    t = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(m - 1, -1, -1):
        ai, row, below = a[i], t[i], t[i + 1]
        for j in range(n - 1, -1, -1):
            if ai == b[j]:
                row[j] = below[j + 1] + 1
            else:
                x, y = below[j], row[j + 1]
                row[j] = x if x >= y else y
    return t


def _walk(a, b):
    """Yields ('keep' | 'delete' | 'insert', item) along one optimal alignment."""
    t = _suffix_table(a, b)
    i = j = 0
    while i < len(a) and j < len(b):
        if a[i] == b[j]:
            yield "keep", a[i]
            i += 1
            j += 1
        elif t[i + 1][j] >= t[i][j + 1]:
            yield "delete", a[i]
            i += 1
        else:
            yield "insert", b[j]
            j += 1
    for k in range(i, len(a)):
        yield "delete", a[k]
    for k in range(j, len(b)):
        yield "insert", b[k]


def lcs_string(a: str, b: str) -> str:
    return "".join(ch for op, ch in _walk(a, b) if op == "keep")


def diff_lines(a: List[str], b: List[str]) -> List[dict]:
    return [{"type": op, "line": line} for op, line in _walk(a, b)]
