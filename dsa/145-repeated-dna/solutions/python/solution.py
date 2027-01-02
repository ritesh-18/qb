# L1: k = 10 case of L2.
# L2: Rabin-Karp. Prefix hashes mod the Mersenne prime 2^61 - 1 give each window's hash in
#     O(1), so one pass is O(n). The first repeat of a hash is checked character by
#     character; after that the hash is trusted. Real collisions fall back to exact checks.
# L3: if some length repeats, every shorter length does too, so binary search the length
#     with the L2 check: O(n log n).

_MOD = (1 << 61) - 1
_BASE = 131


class _Hasher:
    """Prefix hashes of s, so any window's hash is available in O(1)."""

    def __init__(self, s):
        self.s = s
        n = len(s)
        self.pre = pre = [0] * (n + 1)
        self.pow = pw = [1] * (n + 1)
        for i, ch in enumerate(s):
            pre[i + 1] = (pre[i] * _BASE + ord(ch)) % _MOD
            pw[i + 1] = pw[i] * _BASE % _MOD

    def repeated_starts(self, k):
        """One start index for every distinct length-k substring that occurs at least twice."""
        s, pre, p = self.s, self.pre, self.pow[k]
        first = {}      # hash -> first start index, or True once that string is reported
        collided = {}   # hash -> [[start, reported], ...] for hashes shared by different strings
        out = []
        for i in range(len(s) - k + 1):
            key = (pre[i + k] - pre[i] * p) % _MOD
            seen = first.get(key)
            if seen is None:
                first[key] = i
            elif seen is True:
                continue
            elif key not in collided:
                if s[seen:seen + k] == s[i:i + k]:
                    out.append(seen)
                    first[key] = True
                else:
                    collided[key] = [[seen, False], [i, False]]
            else:
                window = s[i:i + k]
                for entry in collided[key]:
                    if s[entry[0]:entry[0] + k] == window:
                        if not entry[1]:
                            entry[1] = True
                            out.append(entry[0])
                        break
                else:
                    collided[key].append([i, False])
        return out


def find_repeated_substrings(s: str, k: float) -> List[str]:
    if isinstance(k, bool) or not isinstance(k, (int, float)) or k != int(k) or k < 1:
        raise ValueError("k must be a positive integer")
    k = int(k)
    if k > len(s):
        return []
    return sorted(s[i:i + k] for i in _Hasher(s).repeated_starts(k))


def find_repeated_dna_sequences(s: str) -> List[str]:
    return find_repeated_substrings(s, 10)


def longest_dup_substring(s: str) -> str:
    hasher = _Hasher(s)
    lo, hi, best = 1, len(s) - 1, ""
    while lo <= hi:
        mid = (lo + hi) // 2
        starts = hasher.repeated_starts(mid)
        if starts:
            best = s[starts[0]:starts[0] + mid]
            lo = mid + 1
        else:
            hi = mid - 1
    return best
