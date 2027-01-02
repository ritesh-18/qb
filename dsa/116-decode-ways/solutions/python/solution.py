# L1: rolling DP, ways(i) = ways(i-1) if s[i-1] is 1..9, plus ways(i-2) if s[i-2:i] is 10..26;
#     O(n) time, O(1) space.
# L2: the same two-variable DP, reduced modulo mod at every step; O(n) time, O(1) space.
# L3: same DP with multiplicities: '*' is 9 single digits, and each pair counts how many of
#     its replacements land in 10..26; O(n) time, O(1) space.

_DIGITS = frozenset("0123456789")
_DIGITS_STAR = frozenset("0123456789*")


def _check_digits(s, allowed, message):
    if not isinstance(s, str) or not set(s) <= allowed:
        raise TypeError(message)


def _check_mod(mod):
    if isinstance(mod, bool) or not isinstance(mod, (int, float)) or mod != int(mod) or mod < 1:
        raise ValueError("mod must be a positive integer")
    return int(mod)


def _decode(s, mod):
    if not s:
        return 0
    prev2, prev1 = 1, 0 if s[0] == "0" else 1
    for i in range(1, len(s)):
        cur = prev1 if s[i] != "0" else 0
        if s[i - 1] == "1" or (s[i - 1] == "2" and s[i] <= "6"):
            cur += prev2
        if mod:
            cur %= mod
        prev2, prev1 = prev1, cur
    return prev1


def num_decodings(s: str) -> int:
    _check_digits(s, _DIGITS, "s may contain only digits")
    return _decode(s, 0)


def num_decodings_mod(s: str, mod: int = 1_000_000_007) -> int:
    _check_digits(s, _DIGITS, "s may contain only digits")
    mod = _check_mod(mod)
    return _decode(s, mod) % mod


def _single_ways(c):
    if c == "*":
        return 9
    return 0 if c == "0" else 1


def _pair_ways(a, b):
    if a == "*" and b == "*":
        return 15  # 11..19 and 21..26
    if a == "*":
        return 2 if b <= "6" else 1  # 1b always, 2b only when b <= 6
    if b == "*":
        return 9 if a == "1" else 6 if a == "2" else 0
    return 1 if 10 <= int(a + b) <= 26 else 0


def num_decodings_wildcard(s: str, mod: int = 1_000_000_007) -> int:
    _check_digits(s, _DIGITS_STAR, "s may contain only digits and *")
    mod = _check_mod(mod)
    if not s:
        return 0
    prev2, prev1 = 1, _single_ways(s[0]) % mod
    for i in range(1, len(s)):
        cur = (_single_ways(s[i]) * prev1 + _pair_ways(s[i - 1], s[i]) * prev2) % mod
        prev2, prev1 = prev1, cur
    return prev1
