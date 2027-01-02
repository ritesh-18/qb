# L1/L2/L3: fixed-size sliding window of length |p| over s, keeping diff[c] =
# (count in p) - (count in window) and the number of characters whose diff != 0.
# The window is an anagram exactly when that number is 0 -- O(|s| + |p|).


def _scan_anagrams(s: str, p: str):
    """Yield the start of every window of s that is an anagram of p (p non-empty)."""
    m, n = len(p), len(s)
    if m > n:
        return
    diff = defaultdict(int)
    wrong = 0

    def bump(ch: str, delta: int) -> None:
        nonlocal wrong
        before = diff[ch]
        diff[ch] = before + delta
        if before == 0:
            wrong += 1
        elif diff[ch] == 0:
            wrong -= 1

    for i in range(m):
        bump(p[i], 1)
        bump(s[i], -1)
    if wrong == 0:
        yield 0
    for right in range(m, n):
        bump(s[right], -1)      # enters the window
        bump(s[right - m], 1)   # leaves the window
        if wrong == 0:
            yield right - m + 1


def check_inclusion(s1: str, s2: str) -> bool:
    if not s1:
        return True
    return next(_scan_anagrams(s2, s1), None) is not None  # stop at the first match


def find_anagrams(s: str, p: str) -> List[int]:
    if not p:
        return list(range(len(s) + 1))
    return list(_scan_anagrams(s, p))
