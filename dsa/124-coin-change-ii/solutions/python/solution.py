# L1: unbounded-knapsack counting with coins in the outer loop, O(amount * coins).
#     For one coin c, ways[x] += ways[x - c] is a running sum along each residue
#     class x = r, r + c, r + 2c, ..., so itertools.accumulate does each pass.
# L2: the same running sums reduced mod 1e9+7, O(amount * coins).
# L3: bounded coins with a sliding-window sum per coin, O(amount * coins);
#     ordered sequences with the amount in the outer loop, O(amount * coins).

MOD = 1_000_000_007


def _is_int(x):
    return not isinstance(x, bool) and isinstance(x, (int, float)) and math.isfinite(x) and x == int(x)


def _validate(amount, coins):
    if not _is_int(amount) or amount < 0:
        raise ValueError("amount must be a non-negative integer")
    for c in coins:
        if not _is_int(c) or c <= 0:
            raise ValueError("coins must be positive integers")
    # The same coin listed twice is still one coin type.
    return int(amount), list(dict.fromkeys(int(c) for c in coins))


def _count_combinations(amount, coins, mod=None):
    ways = [0] * (amount + 1)
    ways[0] = 1
    for coin in coins:
        for r in range(min(coin, amount + 1)):
            run = accumulate(ways[r::coin])
            ways[r::coin] = [v % mod for v in run] if mod else list(run)
    return ways[amount]


def change(amount: float, coins: List[int]) -> int:
    amount, coins = _validate(amount, coins)
    return _count_combinations(amount, coins)


def change_mod(amount: int, coins: List[int]) -> int:
    amount, coins = _validate(amount, coins)
    return _count_combinations(amount, coins, MOD)


def change_bounded(amount: int, coins: List[int], counts: List[int]) -> int:
    if len(coins) != len(counts):
        raise ValueError("coins and counts must have the same length")
    amount, types = _validate(amount, coins)
    if len(types) != len(coins):
        raise ValueError("coins must be distinct")
    for k in counts:
        if not _is_int(k) or k < 0:
            raise ValueError("counts must be non-negative integers")

    prev = [0] * (amount + 1)
    prev[0] = 1
    for coin, limit in zip(types, counts):
        span = (int(limit) + 1) * coin  # using limit + 1 coins is not allowed
        nxt = [0] * (amount + 1)
        # nxt[x] = prev[x] + prev[x - coin] + ... + prev[x - limit*coin]
        #        = nxt[x - coin] + prev[x] - prev[x - span]
        for x in range(amount + 1):
            v = prev[x]
            if x >= coin:
                v += nxt[x - coin]
            if x >= span:
                v -= prev[x - span]
            nxt[x] = v % MOD
        prev = nxt
    return prev[amount]


def count_ordered(amount: int, coins: List[int]) -> int:
    amount, coins = _validate(amount, coins)
    ways = [0] * (amount + 1)
    ways[0] = 1
    # Amount in the outer loop: the last coin can be any type, so orders count.
    for x in range(1, amount + 1):
        ways[x] = sum(ways[x - c] for c in coins if c <= x) % MOD
    return ways[amount]
