# L1/L2: track the range [lo, hi] of possible open counts; '*' widens it,
#        O(n) time, O(1) space.
# L3: two index stacks: match ')' with an open '(' else an earlier '*', then match
#     leftover '(' with a later '*'; unused '*' become '_', O(n) time and space.


def _validate(s):
    for i, c in enumerate(s):
        if c not in "()*":
            raise ValueError(f"unexpected character {c!r} at index {i}")


def check_valid_string(s: str) -> bool:
    _validate(s)
    lo = hi = 0
    for c in s:
        if c == "(":
            lo, hi = lo + 1, hi + 1
        elif c == ")":
            lo, hi = lo - 1, hi - 1
        else:
            lo, hi = lo - 1, hi + 1
        if hi < 0:  # too many ')' even if every '*' is '('
            return False
        lo = max(lo, 0)  # negative counts are never a real option
    return lo == 0


def resolve_stars(s: str) -> Optional[str]:
    _validate(s)
    out = list(s)
    opens, stars = [], []
    for i, c in enumerate(s):
        if c == "(":
            opens.append(i)
        elif c == "*":
            stars.append(i)
        elif opens:
            opens.pop()
        elif stars:
            out[stars.pop()] = "("
        else:
            return None
    while opens:  # each leftover '(' needs a '*' to its right
        if not stars or stars[-1] < opens[-1]:
            return None
        out[stars.pop()] = ")"
        opens.pop()
    return "".join(out).replace("*", "_")
