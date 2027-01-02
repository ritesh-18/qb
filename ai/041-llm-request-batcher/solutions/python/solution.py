# Approach
# L1: embed() queues (text, future) and returns the future. A full queue is dispatched at
#     once; otherwise the first queued item arms a loop.call_later(max_wait) timer that later
#     items don't reset. A dispatch sends the queue to embed_batch as a background task and
#     settles each item's future from the results (a thrown call or wrong count fails all).
# L2: plan_batches greedily groups indices in order, closing a group at max_batch_size or
#     when the next item would exceed max_batch_tokens; dispatch calls embed_batch per group.
# L3: a per-item exception fails just that item. With max_retries, only the failed items
#     are re-sent, immediately; successful items resolve without waiting for the retries.
import asyncio


def plan_batches(token_counts: List[int], max_batch_size: int, max_batch_tokens: float = math.inf) -> List[List[int]]:
    if max_batch_tokens is None:
        max_batch_tokens = math.inf
    batches: List[List[int]] = []
    current: List[int] = []
    tokens = 0
    for i, t in enumerate(token_counts):
        if t > max_batch_tokens:
            raise ValueError(f'item {i} has {t} tokens, more than maxBatchTokens {max_batch_tokens}')
        if current and (len(current) >= max_batch_size or tokens + t > max_batch_tokens):
            batches.append(current)
            current, tokens = [], 0
        current.append(i)
        tokens += t
    if current:
        batches.append(current)
    return batches


class EmbedBatcher:
    def __init__(self, opts: dict):
        size = opts.get('maxBatchSize')
        if not (isinstance(size, (int, float)) and size >= 1):
            raise ValueError('maxBatchSize must be >= 1')
        self._embed_batch = opts['embedBatch']
        self._max_size = size
        self._max_wait_s = opts['maxWaitMs'] / 1000
        tokens = opts.get('maxBatchTokens')
        self._max_tokens = math.inf if tokens is None else tokens
        self._count_tokens = opts.get('countTokens') or (lambda t: math.ceil(len(t) / 4))
        self._max_retries = opts.get('maxRetries') or 0
        self._queue: List[dict] = []
        self._queued_tokens = 0
        self._timer: Optional[asyncio.TimerHandle] = None
        self._in_flight: Set[asyncio.Task] = set()
        self._batches = 0
        self._items = 0

    def embed(self, text: str) -> 'asyncio.Future':
        loop = asyncio.get_event_loop()
        fut = loop.create_future()
        tokens = self._count_tokens(text)
        if tokens > self._max_tokens:
            fut.set_exception(ValueError(f'text has {tokens} tokens, more than maxBatchTokens {self._max_tokens}'))
            return fut
        self._queue.append({'text': text, 'tokens': tokens, 'future': fut})
        self._queued_tokens += tokens
        if len(self._queue) >= self._max_size or self._queued_tokens >= self._max_tokens:
            self._dispatch()
        elif self._timer is None:
            # Measured from the first queued item, so nothing waits longer than max_wait.
            self._timer = loop.call_later(self._max_wait_s, self._dispatch)
        return fut

    async def flush(self) -> None:
        """Send everything queued now; return when all in-flight work (and retries) settled."""
        self._dispatch()
        while self._in_flight:
            await asyncio.gather(*list(self._in_flight))

    def stats(self) -> dict:
        return {'batches': self._batches, 'items': self._items}

    def _dispatch(self) -> None:
        if self._timer is not None:
            self._timer.cancel()
            self._timer = None
        items, self._queue, self._queued_tokens = self._queue, [], 0
        if not items:
            return
        for group in plan_batches([i['tokens'] for i in items], self._max_size, self._max_tokens):
            self._send([items[i] for i in group], 0)

    def _send(self, items: List[dict], attempt: int) -> None:
        """Call embed_batch right now (like the TS version) and settle the items in a task."""
        self._batches += 1
        self._items += len(items)
        try:
            pending = self._embed_batch([i['text'] for i in items])
        except Exception as err:
            pending = err
        task = asyncio.ensure_future(self._settle(items, attempt, pending))
        self._in_flight.add(task)
        task.add_done_callback(self._in_flight.discard)

    async def _settle(self, items: List[dict], attempt: int, pending: Any) -> None:
        try:
            if isinstance(pending, Exception):
                raise pending
            results = await pending
            if len(results) != len(items):
                raise Exception(f'embedBatch returned {len(results)} results for {len(items)} inputs (length mismatch)')
        except Exception as err:
            results = [err] * len(items)  # a whole-batch failure fails every item

        failed = []
        for item, r in zip(items, results):
            if isinstance(r, BaseException):
                failed.append((item, r))
            elif not item['future'].done():
                item['future'].set_result(r)  # successes don't wait for neighbours' retries
        if not failed:
            return
        if attempt < self._max_retries:
            self._send([item for item, _ in failed], attempt + 1)  # retry only the failures
            return
        for item, err in failed:
            if not item['future'].done():
                item['future'].set_exception(err)
