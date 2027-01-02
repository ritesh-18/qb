# L1/L2 combination_sum2: sort, backtrack from i + 1 (no element reuse), skip equal neighbours
# in the same loop (no duplicate combinations), break once a value exceeds what's left.
# L3 combination_sum_k: k distinct numbers from 1..max_value summing to n, pruned by the
# smallest and largest sums still possible with the numbers left to pick.


def _is_int(x) -> bool:
    return not isinstance(x, bool) and (isinstance(x, int) or (isinstance(x, float) and x.is_integer()))


def combination_sum2(candidates: List[float], target: int) -> List[List[int]]:
    for c in candidates:
        if not _is_int(c) or c <= 0:
            raise ValueError(f"candidate {c} must be a positive integer")
    if not _is_int(target) or target < 0:
        raise ValueError("target must be a non-negative integer")
    vals = sorted(candidates)
    out: List[List[int]] = []
    cur: List[int] = []

    def go(start: int, remaining: int) -> None:
        if remaining == 0:
            out.append(cur[:])
            return
        for i in range(start, len(vals)):
            c = vals[i]
            if c > remaining:
                break
            if i > start and c == vals[i - 1]:
                continue
            cur.append(c)
            go(i + 1, remaining - c)
            cur.pop()

    go(0, target)
    return out


def combination_sum_k(k: float, n: int, max_value: int = 9) -> List[List[int]]:
    if not _is_int(k) or k < 1:
        raise ValueError("k must be a positive integer")
    if not _is_int(n):
        raise ValueError("n must be an integer")
    if not _is_int(max_value) or max_value < 1:
        raise ValueError("max_value must be a positive integer")
    k, n, max_value = int(k), int(n), int(max_value)

    def run(a: int, r: int) -> int:
        """Sum of r consecutive integers starting at a."""
        return r * (2 * a + r - 1) // 2

    out: List[List[int]] = []
    cur: List[int] = []

    def go(nxt: int, left: int, need: int) -> None:
        if left == 0:
            if need == 0:
                out.append(cur[:])
            return
        if max_value - nxt + 1 < left:
            return  # not enough numbers left
        if need < run(nxt, left) or need > run(max_value - left + 1, left):
            return
        for v in range(nxt, max_value - left + 2):
            if run(v, left) > need:
                break  # the smallest possible sum from here is already too big
            cur.append(v)
            go(v + 1, left - 1, need - v)
            cur.pop()

    go(1, k, n)
    return out
