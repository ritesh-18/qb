# ways[j] = number of ways to form t[:j] from the part of s seen so far. Each
# character ch of s updates only the positions j where t[j-1] == ch, largest j
# first, so ways[j-1] still holds its value from before ch.
# L1: exact counts, O(|s| * matches) time, O(|t|) space.
# L2: the same DP mod 1e9+7. Each update at most doubles a value, so the row is
#     reduced only every 32 characters (values stay below 2^62), O(|s| * matches).
# L3: SubsequenceCounter keeps that state between chunks, O(|t|) memory;
#     distinct subsequences of s: each char doubles the count, minus what that
#     char added at its previous occurrence, O(|s|).

MOD = 1_000_000_007


class SubsequenceCounter:
    def __init__(self, t: str, mod: Optional[int] = MOD):
        self._n = len(t)
        self._mod = mod
        self._ways = [1] + [0] * len(t)
        self._unreduced = 0  # characters applied since the last reduction mod `mod`
        self._positions = defaultdict(list)  # char -> 1-based positions in t, largest first
        for j in range(len(t), 0, -1):
            self._positions[t[j - 1]].append(j)

    def push(self, chunk: str) -> None:
        ways, positions, mod = self._ways, self._positions, self._mod
        for ch in chunk:
            pos = positions.get(ch)
            if not pos:
                continue  # a character not in t changes nothing
            for j in pos:
                ways[j] += ways[j - 1]
            if mod:
                self._unreduced += 1
                if self._unreduced == 32:
                    ways[:] = [w % mod for w in ways]
                    self._unreduced = 0

    def count(self) -> int:
        w = self._ways[self._n]
        return w % self._mod if self._mod else w


def num_distinct(s: str, t: str) -> int:
    counter = SubsequenceCounter(t, mod=None)
    counter.push(s)
    return counter.count()


def num_distinct_mod(s: str, t: str) -> int:
    counter = SubsequenceCounter(t)
    counter.push(s)
    return counter.count()


def count_distinct_subsequences(s: str) -> int:
    total = 1  # distinct subsequences so far, including the empty one
    last_added = {}
    for ch in s:
        added = (total - last_added.get(ch, 0)) % MOD
        last_added[ch] = (last_added.get(ch, 0) + added) % MOD
        total = (total + added) % MOD
    return (total - 1) % MOD
