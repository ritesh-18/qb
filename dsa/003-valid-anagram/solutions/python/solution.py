# L1: 26 letter counts -- O(n) time, O(1) space.
# L2: fixed-size sliding window tracking how many letters mismatch -- O(|s| + |p|).
# L3: NFC-normalise, then compare code-point counts -- O(n).
import unicodedata


def is_anagram(s: str, t: str) -> bool:
    if len(s) != len(t):
        return False
    counts = [0] * 26
    for a, b in zip(s, t):
        counts[ord(a) - 97] += 1
        counts[ord(b) - 97] -= 1
    return not any(counts)


def find_anagrams(s: str, p: str) -> List[int]:
    m = len(p)
    if m == 0 or m > len(s):
        return []
    diff = [0] * 26  # (count in window) - (count in p)
    for ch in p:
        diff[ord(ch) - 97] -= 1
    mismatched = sum(1 for d in diff if d)

    def bump(c: int, delta: int) -> None:
        nonlocal mismatched
        before = diff[c]
        diff[c] = before + delta
        if before == 0:
            mismatched += 1
        elif diff[c] == 0:
            mismatched -= 1

    out = []
    for i, ch in enumerate(s):
        bump(ord(ch) - 97, 1)
        if i >= m:
            bump(ord(s[i - m]) - 97, -1)
        if i >= m - 1 and mismatched == 0:
            out.append(i - m + 1)
    return out


def is_anagram_unicode(s: str, t: str) -> bool:
    return Counter(unicodedata.normalize("NFC", s)) == Counter(unicodedata.normalize("NFC", t))
