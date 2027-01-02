# L1: Levenshtein by dynamic programming with two rolling rows (the shorter string as the row).
# L2: optimal string alignment (restricted Damerau-Levenshtein): a third row (i-2) allows an
#     adjacent swap at cost 1; similarity = 1 - distance / max length (two empty strings -> 1).
# L3: banded DP (Ukkonen): only cells within max_distance of the diagonal can stay under the
#     bound, so fill that band and stop as soon as a whole row exceeds it (None = too far).
#     fuzzy_match filters by length difference, runs the banded DP, sorts by (distance, index).
# Python strings index by code point, so emoji count as one character.


def _is_int(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and float(x).is_integer()


def levenshtein(a: str, b: str) -> int:  # L1, L2, L3
    if len(a) < len(b):
        a, b = b, a  # keep the row as short as possible
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i] + [0] * len(b)
        for j, cb in enumerate(b, 1):
            cur[j] = min(prev[j - 1] + (ca != cb), prev[j] + 1, cur[j - 1] + 1)
        prev = cur
    return prev[-1]


def damerau_levenshtein(a: str, b: str) -> int:  # L2
    m = len(b)
    prev2 = [0] * (m + 1)
    prev = list(range(m + 1))
    for i in range(1, len(a) + 1):
        cur = [i] + [0] * m
        for j in range(1, m + 1):
            v = min(prev[j - 1] + (a[i - 1] != b[j - 1]), prev[j] + 1, cur[j - 1] + 1)
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                v = min(v, prev2[j - 2] + 1)
            cur[j] = v
        prev2, prev = prev, cur
    return prev[m]


def similarity(a: str, b: str, opts: dict = None) -> float:  # L2
    opts = opts or {}
    if opts.get("caseInsensitive"):
        a, b = a.lower(), b.lower()
    max_len = max(len(a), len(b))
    if max_len == 0:
        return 1
    d = damerau_levenshtein(a, b) if opts.get("damerau") else levenshtein(a, b)
    return 1 - d / max_len


def _banded(a: str, b: str, k: int) -> Optional[int]:
    n, m = len(a), len(b)
    if abs(n - m) > k:
        return None  # the length difference alone needs that many edits
    if n == 0:
        return m
    if m == 0:
        return n
    inf = k + 1  # any value > k means "too far"
    prev = [j if j <= k else inf for j in range(m + 1)]
    for i in range(1, n + 1):
        cur = [inf] * (m + 1)
        row_min = inf
        if i <= k:
            cur[0] = row_min = i
        for j in range(max(1, i - k), min(m, i + k) + 1):
            v = min(prev[j - 1] + (a[i - 1] != b[j - 1]), prev[j] + 1, cur[j - 1] + 1, inf)
            cur[j] = v
            row_min = min(row_min, v)
        if row_min > k:
            return None  # every path already costs more than k
        prev = cur
    return prev[m] if prev[m] <= k else None


def _check_max_distance(max_distance) -> int:
    if not _is_int(max_distance) or max_distance < 0:
        raise ValueError("maxDistance must be a non-negative integer")
    return int(max_distance)


def bounded_levenshtein(a: str, b: str, max_distance: int) -> Optional[int]:  # L3
    return _banded(a, b, _check_max_distance(max_distance))


def fuzzy_match(query: str, candidates: List[str], opts: dict) -> List[dict]:  # L3
    k = _check_max_distance(opts.get("maxDistance"))
    limit = opts.get("limit")
    fold = opts.get("caseInsensitive", False)
    q = query.lower() if fold else query
    out = []
    for index, candidate in enumerate(candidates):
        c = candidate.lower() if fold else candidate
        if abs(len(c) - len(q)) > k:
            continue  # cheap length filter first
        d = _banded(q, c, k)
        if d is not None:
            out.append({"candidate": candidate, "index": index, "distance": d})
    out.sort(key=lambda r: (r["distance"], r["index"]))
    return out if limit is None else out[:int(limit)]
