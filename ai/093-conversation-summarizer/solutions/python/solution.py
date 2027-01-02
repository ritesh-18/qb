# L1: keep turns verbatim; after an add pushes the total over maxTokens, summarize every turn
#     except the newest keepRecent into one level-0 summary. Turns are dropped only after the
#     summary exists, so a failing LLM call loses nothing. An asyncio.Lock serializes adds.
# L2: roll-up like a counter: whenever `fanout` summaries share a level, merge them into one
#     summary a level higher, placed where the oldest of the group was, and repeat upwards.
# L3: pinned facts are kept verbatim, counted in tokens(), passed to every summarize call and
#     capped by maxPinnedTokens; pinned turns move to the pinned list instead of a summary.
import asyncio


def _is_count(n):
    return isinstance(n, (int, float)) and n >= 0 and float(n).is_integer()


class RollingMemory:  # L1, L2, L3
    def __init__(self, opts):
        self._count = opts['countTokens']
        self._summarize = opts['summarize']
        self._max_tokens = opts['maxTokens']
        self._keep_recent = opts['keepRecent']
        fanout = opts.get('fanout')
        self._fanout = math.inf if fanout is None else fanout
        max_pinned = opts.get('maxPinnedTokens')
        self._max_pinned = math.inf if max_pinned is None else max_pinned
        if not self._max_tokens > 0:
            raise ValueError('maxTokens must be > 0')
        if not _is_count(self._keep_recent):
            raise ValueError('keepRecent must be an integer >= 0')
        if not self._fanout >= 2:
            raise ValueError('fanout must be >= 2')
        self._keep_recent = int(self._keep_recent)
        self._pinned = []
        self._summaries = []
        self._recent = []
        self._lock = None  # created inside the running event loop

    async def add(self, turn):
        if self._lock is None:
            self._lock = asyncio.Lock()
        async with self._lock:
            await self._do_add(dict(turn))

    def context(self):
        return {
            'pinned': list(self._pinned),
            'summaries': [dict(s) for s in self._summaries],
            'recent': [dict(t) for t in self._recent],
        }

    def tokens(self):
        return (sum(self._count(p) for p in self._pinned)
                + sum(self._count(s['text']) for s in self._summaries)
                + sum(self._count(t['content']) for t in self._recent))

    def pin(self, fact):
        if fact in self._pinned:
            return
        if not self._fits_pinned(fact):
            raise ValueError('pinned facts would exceed maxPinnedTokens')
        self._pinned.append(fact)

    def unpin(self, fact):
        if fact not in self._pinned:
            return False
        self._pinned.remove(fact)
        return True

    def _fits_pinned(self, fact):
        used = sum(self._count(p) for p in self._pinned)
        return used + self._count(fact) <= self._max_pinned

    async def _do_add(self, turn):
        self._recent.append(turn)
        if self.tokens() <= self._max_tokens or len(self._recent) <= self._keep_recent:
            return
        older = self._recent[:len(self._recent) - self._keep_recent]
        texts = []
        for t in older:
            content = t['content']
            if t.get('pinned') and (content in self._pinned or self._fits_pinned(content)):
                if content not in self._pinned:
                    self._pinned.append(content)
            else:
                texts.append(f"{t['role']}: {content}")
        if texts:
            text = await self._summarize({'texts': texts, 'level': 0, 'pinned': list(self._pinned)})
            self._summaries.append({'level': 0, 'text': text, 'turns': len(texts)})
        del self._recent[:len(older)]
        await self._roll_up(0)

    async def _roll_up(self, level):
        while True:
            group = [s for s in self._summaries if s['level'] == level]
            if len(group) < self._fanout:
                return
            text = await self._summarize({'texts': [s['text'] for s in group],
                                          'level': level + 1, 'pinned': list(self._pinned)})
            merged = {'level': level + 1, 'text': text, 'turns': sum(s['turns'] for s in group)}
            at = next(i for i, s in enumerate(self._summaries) if s is group[0])
            kept = [s for s in self._summaries if s['level'] != level]
            kept.insert(at, merged)
            self._summaries = kept
            level += 1
