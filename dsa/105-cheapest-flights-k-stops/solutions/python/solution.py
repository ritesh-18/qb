# L1/L2: Bellman-Ford limited to k + 1 rounds, each round reading only the previous round's
#        prices so one round can't chain two flights; O(min(k, n) * e) time, O(n) space.
# L3: same rounds with an extra dimension for coupons used (best[c][city]);
#     each flight is taken at full price or half price (c + 1), O(min(k, n) * C * e).


def _is_int(x):
    return not isinstance(x, bool) and isinstance(x, (int, float)) and x == int(x)


def _validate(n, flights, src, dst, k):
    if not _is_int(n) or n < 1:
        raise ValueError(f"n must be a positive integer, got {n}")

    def city(x):
        if not _is_int(x) or x < 0 or x >= n:
            raise ValueError(f"city {x} is out of range [0, {n})")
        return int(x)

    city(src)
    city(dst)
    if not _is_int(k) or k < 0:
        raise ValueError(f"k must be a non-negative integer, got {k}")
    out = []
    for u, v, p in flights:
        if not _is_int(p) or p < 0:
            raise ValueError(f"price must be a non-negative integer, got {p}")
        out.append((city(u), city(v), int(p)))
    return int(n), out, int(src), int(dst), int(k)


def find_cheapest_price(n: int, flights: List[List[int]], src: int, dst: int, k: int) -> int:
    n, flights, src, dst, k = _validate(n, flights, src, dst, k)
    inf = math.inf
    prev = [inf] * n
    prev[src] = 0
    for _ in range(min(k + 1, n - 1)):  # a cheapest route never needs more than n - 1 flights
        cur = prev[:]
        changed = False
        for u, v, p in flights:
            cand = prev[u] + p
            if cand < cur[v]:
                cur[v] = cand
                changed = True
        prev = cur
        if not changed:
            break
    return -1 if prev[dst] == inf else prev[dst]


def find_cheapest_price_with_coupons(
    n: int, flights: List[List[int]], src: int, dst: int, k: int, coupons: int
) -> int:
    n, flights, src, dst, k = _validate(n, flights, src, dst, k)
    if not _is_int(coupons) or coupons < 0:
        raise ValueError(f"coupons must be a non-negative integer, got {coupons}")
    top = min(int(coupons), k + 1)  # can't use more coupons than flights
    inf = math.inf
    prev = [[inf] * n for _ in range(top + 1)]
    prev[0][src] = 0
    for _ in range(min(k + 1, n - 1)):
        cur = [row[:] for row in prev]
        changed = False
        for c in range(top + 1):
            frm, same = prev[c], cur[c]
            nxt = cur[c + 1] if c < top else None
            for u, v, p in flights:
                base = frm[u]
                if base == inf:
                    continue
                if base + p < same[v]:
                    same[v] = base + p
                    changed = True
                if nxt is not None and base + p // 2 < nxt[v]:
                    nxt[v] = base + p // 2
                    changed = True
        prev = cur
        if not changed:
            break
    best = min(row[dst] for row in prev)
    return -1 if best == inf else best
