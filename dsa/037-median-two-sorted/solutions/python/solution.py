# L1/L2: binary search the split of the shorter array so that the combined left half holds
#        (m + n + 1) // 2 values and every left value <= every right value -- O(log min(m, n)).
# L3: the same partition search with a left half of exactly k values -- O(log min(m, n)).

INF = math.inf


def find_median_sorted_arrays(a: List[int], b: List[int]) -> float:
    if len(a) > len(b):
        a, b = b, a  # search the shorter array
    m, n = len(a), len(b)
    if m + n == 0:
        raise ValueError("both arrays are empty")
    half = (m + n + 1) // 2
    lo, hi = 0, m
    while lo <= hi:
        i = (lo + hi) // 2  # take i from a and half - i from b
        j = half - i
        a_left = a[i - 1] if i > 0 else -INF
        a_right = a[i] if i < m else INF
        b_left = b[j - 1] if j > 0 else -INF
        b_right = b[j] if j < n else INF
        if a_left <= b_right and b_left <= a_right:
            left_max = max(a_left, b_left)
            if (m + n) % 2:
                return left_max
            return (left_max + min(a_right, b_right)) / 2
        if a_left > b_right:
            hi = i - 1  # took too many from a
        else:
            lo = i + 1  # took too few from a
    raise ValueError("inputs must be sorted")


def kth_of_two_sorted(a: List[int], b: List[int], k: float) -> int:
    if len(a) > len(b):
        a, b = b, a
    m, n = len(a), len(b)
    if not float(k).is_integer() or k < 1 or k > m + n:
        raise ValueError(f"k must be in 1..{m + n}")
    k = int(k)
    lo, hi = max(0, k - n), min(k, m)
    while lo <= hi:
        i = (lo + hi) // 2
        j = k - i
        a_left = a[i - 1] if i > 0 else -INF
        a_right = a[i] if i < m else INF
        b_left = b[j - 1] if j > 0 else -INF
        b_right = b[j] if j < n else INF
        if a_left <= b_right and b_left <= a_right:
            return max(a_left, b_left)
        if a_left > b_right:
            hi = i - 1
        else:
            lo = i + 1
    raise ValueError("inputs must be sorted")
