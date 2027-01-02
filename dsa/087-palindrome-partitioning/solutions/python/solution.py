# L1 partition: palindrome table is_pal[i][j] in O(n^2), then backtracking, shortest first piece first.
# L2 min_cut: expand around every centre; each palindrome s[l..r] offers cuts[r+1] = cuts[l] + 1. O(n^2).
# L3 min_changes_kpalindromes: cost[i][j] = changes to make s[i..j] a palindrome, then a
# rolling DP over the number of parts. O(k * n^2).


def partition(s: str) -> List[List[str]]:
    n = len(s)
    is_pal = [[False] * n for _ in range(n)]
    for i in range(n - 1, -1, -1):
        for j in range(i, n):
            is_pal[i][j] = s[i] == s[j] and (j - i < 2 or is_pal[i + 1][j - 1])
    out: List[List[str]] = []
    parts: List[str] = []

    def go(start: int) -> None:
        if start == n:
            out.append(parts[:])
            return
        for end in range(start, n):
            if is_pal[start][end]:
                parts.append(s[start:end + 1])
                go(end + 1)
                parts.pop()

    go(0)
    return out


def min_cut(s: str) -> int:
    n = len(s)
    if n == 0:
        return 0
    # cuts[i] = fewest cuts for the prefix of length i; cuts[0] = -1 so a whole-prefix palindrome costs 0.
    cuts = list(range(-1, n))
    for center in range(n):
        for l, r in ((center, center), (center, center + 1)):
            while l >= 0 and r < n and s[l] == s[r]:
                if cuts[l] + 1 < cuts[r + 1]:
                    cuts[r + 1] = cuts[l] + 1
                l -= 1
                r += 1
    return cuts[n]


def min_changes_kpalindromes(s: str, k: float) -> int:
    n = len(s)
    if isinstance(k, bool) or not isinstance(k, (int, float)) or k != int(k) or not 1 <= k <= n:
        raise ValueError(f"k must be an integer between 1 and {n}")
    k = int(k)
    cost = [[0] * n for _ in range(n)]
    for length in range(2, n + 1):
        for i in range(n - length + 1):
            j = i + length - 1
            cost[i][j] = (s[i] != s[j]) + (cost[i + 1][j - 1] if length > 2 else 0)
    # dp[j] = best cost to split the prefix of length j into p parts (rolling over p).
    dp = [math.inf] * (n + 1)
    for j in range(1, n + 1):
        dp[j] = cost[0][j - 1]
    for p in range(2, k + 1):
        nxt = [math.inf] * (n + 1)
        for j in range(p, n + 1):
            nxt[j] = min(dp[i] + cost[i][j - 1] for i in range(p - 1, j))
        dp = nxt
    return dp[n]
