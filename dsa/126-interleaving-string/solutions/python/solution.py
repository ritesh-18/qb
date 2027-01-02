# L1/L2: one boolean DP row over s2: dp[j] = can s1[:i] and s2[:j] make s3[:i+j],
#        O(m * n) time, O(n) space, no recursion.
# L3: suffix table ok[i][j] for s1[i:], s2[j:] -> s3[i+j:], then a forward walk
#     preferring '1' (s1) whenever it still completes, O(m * n); counting choice
#     strings is the same row DP with sums mod 1e9+7, O(m * n).

MOD = 1_000_000_007


def is_interleave(s1: str, s2: str, s3: str) -> bool:
    m, n = len(s1), len(s2)
    if m + n != len(s3):
        return False
    dp = [False] * (n + 1)
    dp[0] = True
    for j in range(1, n + 1):
        dp[j] = dp[j - 1] and s2[j - 1] == s3[j - 1]
    for i in range(1, m + 1):
        c1 = s1[i - 1]
        dp[0] = dp[0] and c1 == s3[i - 1]
        for j in range(1, n + 1):
            c3 = s3[i + j - 1]
            # dp[j] still holds the row above (take from s1); dp[j-1] is this row (take from s2).
            dp[j] = (dp[j] and c1 == c3) or (dp[j - 1] and s2[j - 1] == c3)
    return dp[n]


def interleave_mask(s1: str, s2: str, s3: str) -> Optional[str]:
    m, n = len(s1), len(s2)
    if m + n != len(s3):
        return None
    ok = [[False] * (n + 1) for _ in range(m + 1)]
    ok[m][n] = True
    for i in range(m, -1, -1):
        row, below = ok[i], ok[i + 1] if i < m else None
        for j in range(n, -1, -1):
            if i == m and j == n:
                continue
            c3 = s3[i + j]
            row[j] = (i < m and s1[i] == c3 and below[j]) or (j < n and s2[j] == c3 and row[j + 1])
    if not ok[0][0]:
        return None

    out, i, j = [], 0, 0
    while i + j < m + n:
        if i < m and s1[i] == s3[i + j] and ok[i + 1][j]:
            out.append("1")
            i += 1
        else:
            out.append("2")
            j += 1
    return "".join(out)


def count_interleavings(s1: str, s2: str, s3: str) -> int:
    m, n = len(s1), len(s2)
    if m + n != len(s3):
        return 0
    ways = [1] + [0] * n
    for j in range(1, n + 1):
        ways[j] = ways[j - 1] if s2[j - 1] == s3[j - 1] else 0
    for i in range(1, m + 1):
        c1 = s1[i - 1]
        ways[0] = ways[0] if c1 == s3[i - 1] else 0
        for j in range(1, n + 1):
            c3 = s3[i + j - 1]
            v = ways[j] if c1 == c3 else 0
            if s2[j - 1] == c3:
                v += ways[j - 1]
            ways[j] = v % MOD
    return ways[n]
