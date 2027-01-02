# L1/L2: sliding window with need[c] (copies still needed, negative = spare) and a
#        `missing` total; shrink whenever the window covers t -- O(|s| + |t|).
# L3: scan forward until t matches as a subsequence (fixes the end), scan backward for the
#     latest start, restart at start + 1 -- O(|s| * |t|).


def min_window(s: str, t: str) -> str:
    if not t or len(t) > len(s):
        return ""
    need = Counter(t)
    missing = len(t)
    left = 0
    best_start, best_len = 0, None
    for right, ch in enumerate(s):
        if need[ch] > 0:
            missing -= 1
        need[ch] -= 1
        if missing > 0:
            continue
        while need[s[left]] < 0:  # drop characters the window has spare copies of
            need[s[left]] += 1
            left += 1
        if best_len is None or right - left + 1 < best_len:
            best_start, best_len = left, right - left + 1
        # give up the leftmost required character and look for the next window
        need[s[left]] += 1
        missing += 1
        left += 1
    return "" if best_len is None else s[best_start:best_start + best_len]


def min_window_subsequence(s: str, t: str) -> str:
    n, m = len(s), len(t)
    if m == 0:
        return ""
    best_start, best_len = -1, None
    i = 0
    while i < n:
        j = 0
        while i < n:
            if s[i] == t[j]:
                j += 1
                if j == m:
                    break
            i += 1
        if j < m:
            break  # no more matches to the right
        end = i
        j = m - 1
        while i >= 0:
            if s[i] == t[j]:
                j -= 1
                if j < 0:
                    break
            i -= 1
        start = i
        if best_len is None or end - start + 1 < best_len:
            best_start, best_len = start, end - start + 1
        i = start + 1
    return "" if best_start == -1 else s[best_start:best_start + best_len]
