# L1/L2: sliding window; jump left past the previous copy of the new character -- O(n).
# L3: sliding window with character counts; shrink while more than k distinct -- O(n).


def _longest_unique_window(s: str) -> Tuple[int, int]:
    """[start, length] of the leftmost longest window with no repeats."""
    last_seen = {}
    left = best_start = best_len = 0
    for right, ch in enumerate(s):
        prev = last_seen.get(ch, -1)
        if prev >= left:
            left = prev + 1  # never move left backwards
        last_seen[ch] = right
        if right - left + 1 > best_len:
            best_len, best_start = right - left + 1, left
    return best_start, best_len


def length_of_longest_substring(s: str) -> int:
    return _longest_unique_window(s)[1]


def longest_unique_substring(s: str) -> str:
    start, length = _longest_unique_window(s)
    return s[start:start + length]


def longest_with_at_most_kdistinct(s: str, k: float) -> int:
    if not float(k).is_integer() or k < 0:
        raise ValueError("k must be a non-negative integer")
    if k == 0:
        return 0
    count = defaultdict(int)
    left = best = 0
    for right, ch in enumerate(s):
        count[ch] += 1
        while len(count) > k:
            d = s[left]
            count[d] -= 1
            if count[d] == 0:
                del count[d]
            left += 1
        best = max(best, right - left + 1)
    return best
