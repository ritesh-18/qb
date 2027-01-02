# L1: two pointers skipping non-ASCII-alphanumerics -- O(n) time, O(1) space.
# L2: walk inwards to the first mismatch, then try skipping either side once -- O(n).
# L3: deletions = n - longest palindromic subsequence, with a rolled 1-D DP -- O(n^2) time, O(n) space.


def _is_alnum(ch: str) -> bool:
    return ch.isascii() and ch.isalnum()


def is_palindrome(s: str) -> bool:
    i, j = 0, len(s) - 1
    while i < j:
        if not _is_alnum(s[i]):
            i += 1
        elif not _is_alnum(s[j]):
            j -= 1
        elif s[i].lower() != s[j].lower():
            return False
        else:
            i += 1
            j -= 1
    return True


def _is_palindrome_range(s: str, i: int, j: int) -> bool:
    while i < j:
        if s[i] != s[j]:
            return False
        i += 1
        j -= 1
    return True


def valid_palindrome_with_one_deletion(s: str) -> bool:
    i, j = 0, len(s) - 1
    while i < j:
        if s[i] != s[j]:
            return _is_palindrome_range(s, i + 1, j) or _is_palindrome_range(s, i, j - 1)
        i += 1
        j -= 1
    return True


def min_deletions_to_palindrome(s: str) -> int:
    n = len(s)
    if n == 0:
        return 0
    dp = [0] * n  # dp[j] = LPS(s[i..j]) for the current i
    for i in range(n - 1, -1, -1):
        dp[i] = 1
        diag = 0  # LPS(s[i+1..j-1]) from the previous row
        si = s[i]
        for j in range(i + 1, n):
            old = dp[j]
            if si == s[j]:
                dp[j] = diag + 2
            elif dp[j - 1] > old:
                dp[j] = dp[j - 1]
            diag = old
    return n - dp[n - 1]


def is_kpalindrome(s: str, k: float) -> bool:
    if not float(k).is_integer() or k < 0:
        raise ValueError("k must be a non-negative integer")
    return min_deletions_to_palindrome(s) <= k
