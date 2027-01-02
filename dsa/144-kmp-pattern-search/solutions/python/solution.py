# L1/L2: Knuth-Morris-Pratt. The prefix function (longest proper border of each prefix)
#        is built in O(m); the scan falls back along it on a mismatch, so find_all is
#        O(n + m) and reports overlapping matches.
# L3: the same automaton fed one character at a time: O(1) amortized per push,
#     O(m) memory however long the stream.


def prefix_function(s: str) -> List[int]:
    pi = [0] * len(s)
    k = 0
    for i in range(1, len(s)):
        while k > 0 and s[i] != s[k]:
            k = pi[k - 1]
        if s[i] == s[k]:
            k += 1
        pi[i] = k
    return pi


def find_all(text: str, pattern: str) -> List[int]:
    m = len(pattern)
    out = []
    if m == 0 or m > len(text):
        return out
    pi = prefix_function(pattern)
    k = 0  # pattern characters matched so far
    for i, ch in enumerate(text):
        while k > 0 and ch != pattern[k]:
            k = pi[k - 1]
        if ch == pattern[k]:
            k += 1
        if k == m:
            out.append(i - m + 1)
            k = pi[k - 1]  # keep going: matches may overlap
    return out


class StreamMatcher:
    def __init__(self, pattern: str):
        if not pattern:
            raise ValueError("pattern must not be empty")
        self._pattern = pattern
        self._pi = prefix_function(pattern)
        self._k = 0
        self._matches = 0

    def push(self, ch: str) -> bool:
        if len(ch) != 1:
            raise ValueError("push takes exactly one character")
        p, pi, k = self._pattern, self._pi, self._k
        while k > 0 and ch != p[k]:
            k = pi[k - 1]
        if ch == p[k]:
            k += 1
        found = k == len(p)
        if found:
            self._matches += 1
            k = pi[k - 1]
        self._k = k
        return found

    @property
    def count(self) -> int:
        return self._matches

    def reset(self) -> None:
        self._k = 0
        self._matches = 0
