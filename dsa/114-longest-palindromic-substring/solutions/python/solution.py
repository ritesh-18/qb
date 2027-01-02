# L1 + L2: expand around centres, O(n^2) time, O(1) extra space. A centre is a whole run of
#          equal characters (covering odd and even lengths at once), so 'aaaa...' is O(n).
# L3: interval DP, dp[i][j] = longest palindromic subsequence of s[i..j], then walk the
#     table from the outside in to rebuild one answer; O(n^2) time and space.


def longest_palindrome(s: str) -> str:
    n = len(s)
    best_start, best_len = 0, 0
    i = 0
    while i < n:
        j = i
        while j + 1 < n and s[j + 1] == s[i]:
            j += 1  # s[i..j] is a run of one character: always a palindrome
        nxt = j + 1
        lo, hi = i - 1, j + 1
        while lo >= 0 and hi < n and s[lo] == s[hi]:
            lo -= 1
            hi += 1
        if hi - lo - 1 > best_len:  # strict '>' keeps the earliest start
            best_start, best_len = lo + 1, hi - lo - 1
        i = nxt
    return s[best_start:best_start + best_len]


def longest_palindromic_subsequence(s: str) -> str:
    n = len(s)
    if n == 0:
        return ""
    dp = [[0] * n for _ in range(n)]
    for i in range(n - 1, -1, -1):
        row, below = dp[i], dp[i + 1] if i + 1 < n else None
        row[i] = 1
        ci = s[i]
        for j in range(i + 1, n):
            if s[j] == ci:
                row[j] = below[j - 1] + 2  # below[i] is 0 when j == i + 1
            else:
                a, b = below[j], row[j - 1]
                row[j] = a if a > b else b

    left, middle = [], ""
    i, j = 0, n - 1
    while i <= j:
        if i == j:
            middle = s[i]
            break
        if s[i] == s[j]:
            left.append(s[i])
            i += 1
            j -= 1
        elif dp[i + 1][j] >= dp[i][j - 1]:
            i += 1
        else:
            j -= 1
    half = "".join(left)
    return half + middle + half[::-1]
