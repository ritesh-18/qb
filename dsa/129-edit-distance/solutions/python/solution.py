# L1/L2: Myers' bit-parallel edit distance (Hyyro's global variant). One big-int
#        bit per character of the shorter string holds the vertical +1/-1 deltas
#        of a DP column, updated once per character of the longer string:
#        O(m * n / w) word operations, O(n) space.
# L2: within_distance only fills the diagonal band |i - j| <= k, capping values
#     at k + 1 and stopping early once a whole row exceeds k, O((m + n) * k).
# L3: suffix table D[i][j] = distance from a[i:] to b[j:], then a forward walk
#     picking keep / replace / delete / insert whenever it stays optimal, O(m * n).


def min_distance(a: str, b: str) -> int:
    if len(b) > len(a):
        a, b = b, a  # distance is symmetric
    n = len(b)
    if n == 0:
        return len(a)
    peq = defaultdict(int)  # char -> bitmask of its positions in b
    for j, ch in enumerate(b):
        peq[ch] |= 1 << j
    full = (1 << n) - 1
    top = 1 << (n - 1)
    pv, mv, score = full, 0, n  # column 0 is 0, 1, ..., n: every vertical delta is +1
    for ch in a:
        eq = peq.get(ch, 0)
        xv = eq | mv
        xh = (((eq & pv) + pv) ^ pv) | eq
        ph = mv | (~(xh | pv) & full)
        mh = pv & xh
        if ph & top:
            score += 1
        elif mh & top:
            score -= 1
        ph = ((ph << 1) | 1) & full  # the row-0 cell always grows by 1
        mh = (mh << 1) & full
        pv = mh | (~(xv | ph) & full)
        mv = ph & xv
    return score


def within_distance(a: str, b: str, k: int) -> bool:
    if isinstance(k, bool) or not isinstance(k, (int, float)) or k != int(k) or k < 0:
        raise ValueError("k must be a non-negative integer")
    k = int(k)
    m, n = len(a), len(b)
    if abs(m - n) > k:
        return False
    width, cap = 2 * k + 1, k + 1  # any value above k is as good as "too far"
    # Row i stores D(i, j) at offset d = j - i + k.
    prev = [cap] * width
    for d in range(k, min(width, n + k + 1)):
        prev[d] = d - k  # D(0, j) = j
    for i in range(1, m + 1):
        cur = [cap] * width
        ca = a[i - 1]
        for d in range(max(0, k - i), min(width, n - i + k + 1)):
            j = i + d - k
            if j == 0:
                v = i
            else:
                v = prev[d] if ca == b[j - 1] else prev[d] + 1  # keep / replace
                if d + 1 < width and prev[d + 1] + 1 < v:
                    v = prev[d + 1] + 1  # delete
                if d > 0 and cur[d - 1] + 1 < v:
                    v = cur[d - 1] + 1  # insert
            cur[d] = v if v < cap else cap
        if min(cur) > k:
            return False  # every path already costs more than k
        prev = cur
    return prev[n - m + k] <= k


def edit_script(a: str, b: str) -> List[Any]:
    m, n = len(a), len(b)
    D = [[0] * (n + 1) for _ in range(m + 1)]
    for j in range(n + 1):
        D[m][j] = n - j
    for i in range(m - 1, -1, -1):
        row, below, ai = D[i], D[i + 1], a[i]
        row[n] = m - i
        for j in range(n - 1, -1, -1):
            if ai == b[j]:
                row[j] = below[j + 1]
            else:
                row[j] = 1 + min(below[j + 1], below[j], row[j + 1])

    ops, i, j = [], 0, 0
    while i < m or j < n:
        here = D[i][j]
        if i < m and j < n and a[i] == b[j] and here == D[i + 1][j + 1]:
            ops.append({"type": "keep", "char": a[i]})
            i += 1
            j += 1
        elif i < m and j < n and here == 1 + D[i + 1][j + 1]:
            ops.append({"type": "replace", "from": a[i], "to": b[j]})
            i += 1
            j += 1
        elif i < m and here == 1 + D[i + 1][j]:
            ops.append({"type": "delete", "char": a[i]})
            i += 1
        else:
            ops.append({"type": "insert", "char": b[j]})
            j += 1
    return ops
