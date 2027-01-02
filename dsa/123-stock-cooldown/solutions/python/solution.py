# L1: three rolling states (held, sold today, resting), O(n) time, O(1) space.
# L2: hold/free state arrays with a per-trade fee and a k-day cooldown, O(n).
# L3: same state arrays, then walk backwards asking which branch of each max
#     produced the value to recover the trades, O(n).


def _read_options(opts):
    opts = opts or {}
    fee = opts.get("fee")
    cooldown = opts.get("cooldown")
    fee = 0 if fee is None else fee
    cooldown = 1 if cooldown is None else cooldown
    if isinstance(fee, bool) or not isinstance(fee, (int, float)) or not math.isfinite(fee) or fee < 0:
        raise ValueError("fee must be a non-negative number")
    if (
        isinstance(cooldown, bool)
        or not isinstance(cooldown, (int, float))
        or not math.isfinite(cooldown)
        or cooldown != int(cooldown)
        or cooldown < 0
    ):
        raise ValueError("cooldown must be a non-negative integer")
    return fee, int(cooldown)


def _run_states(prices, fee, cooldown):
    # hold[i]: best profit at the end of day i owning a share; free[i]: owning nothing.
    n = len(prices)
    hold, free = [0] * n, [0] * n
    for i, p in enumerate(prices):
        if i == 0:
            hold[0], free[0] = -p, 0
            continue
        # A buy today needs the last sell on day i - cooldown - 1 or earlier.
        before = free[i - cooldown - 1] if i - cooldown - 1 >= 0 else 0
        hold[i] = max(hold[i - 1], before - p)
        free[i] = max(free[i - 1], hold[i - 1] + p - fee)
    return hold, free


def max_profit_cooldown(prices: List[int]) -> int:
    held, sold, rest = -math.inf, 0, 0
    for p in prices:
        held, sold, rest = max(held, rest - p), held + p, max(rest, sold)
    return max(sold, rest)


def max_profit_general(prices: List[int], opts: dict = None) -> int:
    fee, cooldown = _read_options(opts)
    if not prices:
        return 0
    return _run_states(prices, fee, cooldown)[1][-1]


def best_trades(prices: List[int], opts: dict = None) -> List[List[int]]:
    fee, cooldown = _read_options(opts)
    if not prices:
        return []
    hold, free = _run_states(prices, fee, cooldown)
    trades, i, holding, sell_day = [], len(prices) - 1, False, -1
    while i >= 0:
        if not holding:
            if i == 0:
                break
            if free[i] != free[i - 1]:
                sell_day, holding = i, True  # sold on day i, held through day i - 1
            i -= 1
        elif i > 0 and hold[i] == hold[i - 1]:
            i -= 1
        else:
            trades.append([i, sell_day])  # bought on day i
            holding = False
            i -= cooldown + 1
    trades.reverse()
    return trades
