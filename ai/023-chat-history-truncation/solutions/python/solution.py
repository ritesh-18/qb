# Approach
# L1: a bounded list; drop from the front when it grows past max_messages; return copies.
# L2: compute the window on read: all system messages first, then walk back from the newest
#     non-system message and stop at the first one that doesn't fit (no gaps).
# L3: same window with summary_reserve held back; messages that overflow are summarised once
#     (awaiting the injected async summarize) and removed only after it succeeds. One in-flight
#     summarisation is shared by concurrent callers.
import asyncio

MESSAGE_OVERHEAD = 4
SUMMARY_PREFIX = "Summary of the earlier conversation: "


class BufferMemory:
    def __init__(self, max_messages: int):
        if isinstance(max_messages, bool) or not isinstance(max_messages, (int, float)) \
                or max_messages != int(max_messages) or max_messages < 1:
            raise ValueError("max_messages must be an integer >= 1")
        self._max = int(max_messages)
        self._items: List[dict] = []

    def add(self, message: dict) -> None:
        self._items.append(message)
        if len(self._items) > self._max:
            del self._items[: len(self._items) - self._max]

    def get_messages(self) -> List[dict]:
        return list(self._items)

    def clear(self) -> None:
        self._items = []


def _cost(count_tokens: Callable[[str], int], m: dict) -> int:
    return count_tokens(m["content"]) + MESSAGE_OVERHEAD


def _split_window(messages: List[dict], budget: int, cost: Callable[[dict], int]):
    """Return (system, dropped, kept): kept is the newest contiguous run that fits."""
    system = [m for m in messages if m["role"] == "system"]
    rest = [m for m in messages if m["role"] != "system"]
    sys_cost = sum(cost(m) for m in system)
    if sys_cost > budget:
        raise Exception("system messages exceed the token budget")
    left = budget - sys_cost
    start = len(rest)
    while start > 0 and cost(rest[start - 1]) <= left:
        left -= cost(rest[start - 1])
        start -= 1
    kept, dropped = rest[start:], rest[:start]
    if rest and not kept:
        raise Exception("latest message does not fit the token budget")
    return system, dropped, kept


class TokenWindowMemory:
    def __init__(self, opts: dict):
        if not opts["maxTokens"] > 0:
            raise ValueError("maxTokens must be > 0")
        self._max_tokens = opts["maxTokens"]
        self._count = opts["countTokens"]
        self._all: List[dict] = []

    def cost(self, m: dict) -> int:
        return _cost(self._count, m)

    def add(self, message: dict) -> None:
        self._all.append(message)

    def get_messages(self) -> List[dict]:
        system, _, kept = _split_window(self._all, self._max_tokens, self.cost)
        return system + kept

    def total_tokens(self) -> int:
        return sum(self.cost(m) for m in self.get_messages())


class SummaryMemory:
    def __init__(self, opts: dict):
        if not opts["maxTokens"] > 0:
            raise ValueError("maxTokens must be > 0")
        if not 0 <= opts["summaryReserve"] < opts["maxTokens"]:
            raise ValueError("summaryReserve must be in [0, maxTokens)")
        self._budget = opts["maxTokens"] - opts["summaryReserve"]
        self._count = opts["countTokens"]
        self._summarize = opts["summarize"]
        self._pending: List[dict] = []  # messages not yet folded into the summary
        self._summary: Optional[str] = None
        self._calls = 0
        self._in_flight: Optional[asyncio.Task] = None

    def add(self, message: dict) -> None:
        self._pending.append(message)

    @property
    def summary_calls(self) -> int:
        return self._calls

    @property
    def current_summary(self) -> Optional[str]:
        return self._summary

    async def _fold(self, dropped: List[dict]) -> None:
        self._calls += 1
        new_summary = await self._summarize({"previousSummary": self._summary, "messages": dropped})
        # Commit only after success, so a failure loses nothing.
        self._summary = new_summary
        gone = {id(m) for m in dropped}
        self._pending = [m for m in self._pending if id(m) not in gone]

    async def get_messages(self) -> List[dict]:
        while self._in_flight is not None:  # share a running summarisation
            await asyncio.shield(self._in_flight)
        cost = lambda m: _cost(self._count, m)
        system, dropped, kept = _split_window(self._pending, self._budget, cost)
        if dropped:
            self._in_flight = asyncio.ensure_future(self._fold(dropped))
            try:
                await self._in_flight
            finally:
                self._in_flight = None
            return await self.get_messages()
        out = list(system)
        if self._summary is not None:
            out.append({"role": "system", "content": SUMMARY_PREFIX + self._summary})
        return out + kept
