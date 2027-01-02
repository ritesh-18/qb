# L1 + L2: expand from each of the 2n - 1 centres, counting every step; O(n^2) time, O(1) space.
#          A run of L equal characters is handled as one centre: it holds L(L+1)/2 palindromes,
#          and only one centred on the whole run can grow past it, so 'aaaa...' is O(n).
# L3: pieces[i] = fewest palindromes covering s[:i]; expand around centres left to right and
#     relax pieces[hi + 1] from pieces[lo]; O(n^2) time, O(n) space. Answer = pieces[n] - 1.


def count_substrings(s: str) -> int:
    n = len(s)
    count = 0
    i = 0
    while i < n:
        j = i
        while j + 1 < n and s[j + 1] == s[i]:
            j += 1
        run = j - i + 1
        count += run * (run + 1) // 2  # every substring of the run
        lo, hi = i - 1, j + 1
        while lo >= 0 and hi < n and s[lo] == s[hi]:
            count += 1
            lo -= 1
            hi += 1
        i = j + 1
    return count


def min_palindrome_cuts(s: str) -> int:
    n = len(s)
    if n == 0:
        return 0
    pieces = list(range(n + 1))  # worst case: every character on its own
    # Any palindrome ending at lo - 1 has its centre before one starting at lo,
    # so pieces[lo] is final by the time it is read.
    for c in range(2 * n - 1):
        lo = c >> 1
        hi = lo + (c & 1)
        while lo >= 0 and hi < n and s[lo] == s[hi]:
            cand = pieces[lo] + 1
            if cand < pieces[hi + 1]:
                pieces[hi + 1] = cand
            lo -= 1
            hi += 1
    return pieces[n] - 1
