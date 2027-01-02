# L1/L2: monotonic stack of days still waiting for a warmer day -- O(n).
# L3: stack of (price, span) with strictly decreasing prices; next() amortised O(1).


def daily_temperatures(temps: List[int]) -> List[int]:
    answer = [0] * len(temps)
    waiting = []  # indices; temperatures decrease from bottom to top
    for i, t in enumerate(temps):
        while waiting and temps[waiting[-1]] < t:
            j = waiting.pop()
            answer[j] = i - j
        waiting.append(i)
    return answer


class StockSpanner:
    def __init__(self):
        self.stack = []  # (price, span)

    def next(self, price: int) -> int:
        span = 1
        # an earlier price <= today's can never stop a future span, so absorb it
        while self.stack and self.stack[-1][0] <= price:
            span += self.stack.pop()[1]
        self.stack.append((price, span))
        return span
