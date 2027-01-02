# L1: rolling Fibonacci DP, O(n) time, O(1) space.
# L2: 2x2 matrix fast exponentiation, O(log n) time.
# L3: counting DP over step sizes, O(n * k); listing by backtracking with sorted sizes.


def _check_count(n, name="n"):
    if isinstance(n, bool) or not isinstance(n, (int, float)) or n != int(n) or n < 0:
        raise ValueError(f"{name} must be a non-negative integer")
    return int(n)


def climb_stairs(n: float) -> int:
    n = _check_count(n)
    prev, curr = 1, 1
    for _ in range(n - 1):
        prev, curr = curr, prev + curr
    return curr


def climb_stairs_mod(n: int, mod: int = 1_000_000_007) -> int:
    n = _check_count(n)
    if isinstance(mod, bool) or mod != int(mod) or mod < 1:
        raise ValueError("mod must be a positive integer")
    mod = int(mod)

    def mul(a, b):
        return (
            (a[0] * b[0] + a[1] * b[2]) % mod,
            (a[0] * b[1] + a[1] * b[3]) % mod,
            (a[2] * b[0] + a[3] * b[2]) % mod,
            (a[2] * b[1] + a[3] * b[3]) % mod,
        )

    result, base = (1, 0, 0, 1), (1, 1, 1, 0)
    while n:
        if n & 1:
            result = mul(result, base)
        base = mul(base, base)
        n >>= 1
    return result[0] % mod  # M^n[0][0] = F(n + 1) = ways(n)


def _clean_steps(steps):
    for s in steps:
        if isinstance(s, bool) or s != int(s) or s < 1:
            raise ValueError("steps must be positive integers")
    return sorted({int(s) for s in steps})


def climb_stairs_with_steps(n: int, steps: List[int]) -> int:
    n = _check_count(n)
    sizes = _clean_steps(steps)
    ways = [0] * (n + 1)
    ways[0] = 1
    for i in range(1, n + 1):
        ways[i] = sum(ways[i - s] for s in sizes if s <= i)
    return ways[n]


def list_climbs(n: int, steps: List[float]) -> List[List[int]]:
    n = _check_count(n)
    sizes = _clean_steps(steps)
    out, path = [], []

    def go(left):
        if left == 0:
            out.append(path[:])
            return
        for s in sizes:
            if s > left:
                break
            path.append(s)
            go(left - s)
            path.pop()

    go(n)  # ascending sizes yield lexicographic order
    return out
