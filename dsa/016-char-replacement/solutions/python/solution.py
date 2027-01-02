# L1/L2: sliding window valid while (length - maxFreq) <= k; maxFreq never decreases, so the
#        window only slides or grows and its final size is the answer -- O(n).
# L3: one exact window per target letter (26 passes), keeping the leftmost longest -- O(26 n).


def _check_k(k) -> None:
    if not float(k).is_integer() or k < 0:
        raise ValueError("k must be a non-negative integer")


def character_replacement(s: str, k: float) -> int:
    _check_k(k)
    count = [0] * 26
    left = max_freq = 0
    for right, ch in enumerate(s):
        c = ord(ch) - 65
        count[c] += 1
        max_freq = max(max_freq, count[c])
        if right - left + 1 - max_freq > k:
            count[ord(s[left]) - 65] -= 1
            left += 1
    return len(s) - left


def character_replacement_window(s: str, k: int) -> Optional[dict]:
    _check_k(k)
    if not s:
        return None
    best_len = best_start = 0
    for target in set(s):  # letters absent from s can never beat a letter present in it
        left = others = 0  # others = characters in the window that are not the target
        for right, ch in enumerate(s):
            if ch != target:
                others += 1
            while others > k:
                if s[left] != target:
                    others -= 1
                left += 1
            length = right - left + 1
            if length > best_len or (length == best_len and left < best_start):
                best_len, best_start = length, left
    # the most frequent letter in the window needs the fewest replacements (ties -> earliest letter)
    window = Counter(s[best_start:best_start + best_len])
    letter = min(window, key=lambda ch: (-window[ch], ch))
    return {"start": best_start, "length": best_len, "letter": letter}
