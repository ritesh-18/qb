# Async-iterator utilities on asyncio (sources may be async or plain iterables).
# L1: map/filter are async generators that await async callbacks; take validates n eagerly and
#     returns early, and closing the source (aclose) is done in a finally so it always cleans up.
# L2: merge keeps one pending __anext__ task per source and yields whichever finishes first
#     (asyncio.wait FIRST_COMPLETED), closing the others on failure or early stop. tee pulls the source
#     once per item under a lock and fans each item out to per-branch queues; the source is closed
#     only when every branch has stopped.
# L3: with_timeout races each __anext__ against a per-chunk deadline (asyncio.wait_for) and closes
#     the source on a stall; with_abort races each pull against the signal's abort event.
import asyncio
import inspect

_map, _filter = map, filter  # the builtins, before this module shadows them


class AbortError(Exception):
    def __init__(self):
        super().__init__('stream aborted')


class StreamTimeout(Exception):
    """Raised on a stall; carries the provided TimeoutError(ms) record."""

    def __init__(self, ms: float):
        super().__init__(f'no chunk within {ms}ms')
        self.ms = ms
        self.error = TimeoutError(ms)


async def _iterate(src):
    """Adapt a plain iterable to an async iterator (async iterables pass through)."""
    for item in src:
        yield item


def _aiter(src):
    return src.__aiter__() if hasattr(src, '__aiter__') else _iterate(src)


async def _resolve(value):
    return await value if inspect.isawaitable(value) else value


async def _close_quietly(it) -> None:
    """Close an iterator without surfacing its errors."""
    close = getattr(it, 'aclose', None)
    if close is not None:
        try:
            await close()
        except Exception:  # noqa: BLE001
            pass


# ---------- L1 ----------

async def map(src: AsyncIterable[Any], fn: Callable[[Any, int], Any]) -> AsyncIterator[Any]:
    i = 0
    async for item in _aiter(src):
        yield await _resolve(fn(item, i))
        i += 1


async def filter(src: AsyncIterable[Any], pred: Callable[[Any, int], Any]) -> AsyncIterator[Any]:
    i = 0
    async for item in _aiter(src):
        if await _resolve(pred(item, i)):
            yield item
        i += 1


def take(src: AsyncIterable[Any], n: int) -> AsyncIterator[Any]:
    if n != int(n) or n < 0:
        raise ValueError('n must be a non-negative integer')

    async def gen():
        if n == 0:
            return  # don't pull anything
        it = _aiter(src)
        count = 0
        try:
            async for item in it:
                yield item
                count += 1
                if count >= n:
                    return
        finally:
            await _close_quietly(it)

    return gen()


async def to_array(src: AsyncIterable[Any]) -> List[Any]:
    return [item async for item in _aiter(src)]


# ---------- L2 ----------

async def merge(*sources: AsyncIterable[Any]) -> AsyncIterator[Any]:
    its = [_aiter(s) for s in sources]
    pending = {asyncio.ensure_future(it.__anext__()): it for it in its}
    try:
        while pending:
            done, _ = await asyncio.wait(pending, return_when=asyncio.FIRST_COMPLETED)
            for task in done:
                it = pending.pop(task)
                try:
                    value = task.result()
                except StopAsyncIteration:
                    continue
                pending[asyncio.ensure_future(it.__anext__())] = it
                yield value
    finally:
        # Consumer stopped early or a source failed: close the rest.
        for task, it in pending.items():
            task.cancel()
            await _close_quietly(it)


def tee(src: AsyncIterable[Any], n: int = 2) -> List[AsyncIterable[Any]]:
    if n != int(n) or n < 1:
        raise ValueError('n must be an integer >= 1')
    it = _aiter(src)
    queues = [deque() for _ in range(int(n))]
    active = set(range(int(n)))
    state = {'done': False, 'error': None, 'lock': None}

    async def read_one(k: int) -> None:
        # Only one pull from the source at a time; every active branch gets the item.
        if state['lock'] is None:  # created on first use, inside the running loop
            state['lock'] = asyncio.Lock()
        async with state['lock']:
            if state['done'] or state['error'] is not None or queues[k]:
                return  # another branch pulled for us while we waited
            try:
                item = await it.__anext__()
            except StopAsyncIteration:
                state['done'] = True
                return
            except Exception as e:  # noqa: BLE001
                state['error'] = e
                return
            for k in active:
                queues[k].append(item)

    async def branch(k: int):
        try:
            while True:
                if queues[k]:
                    yield queues[k].popleft()
                elif state['error'] is not None:
                    raise state['error']
                elif state['done']:
                    return
                else:
                    await read_one(k)
        finally:
            active.discard(k)
            queues[k].clear()
            if not active and not state['done'] and state['error'] is None:
                state['done'] = True
                await _close_quietly(it)

    return [branch(k) for k in range(int(n))]


# ---------- L3 ----------

def with_timeout(src: AsyncIterable[Any], ms: float) -> AsyncIterator[Any]:
    if not (0 < ms < math.inf):
        raise ValueError('ms must be a positive number')

    async def gen():
        it = _aiter(src)
        finished = False
        try:
            while True:
                try:
                    # The clock only runs while we wait for the source, not while the consumer works.
                    item = await asyncio.wait_for(it.__anext__(), ms / 1000)
                except StopAsyncIteration:
                    finished = True
                    return
                except asyncio.TimeoutError:
                    raise StreamTimeout(ms) from None
                yield item
        finally:
            if not finished:
                await _close_quietly(it)

    return gen()


def with_abort(src: AsyncIterable[Any], signal: Any) -> AsyncIterator[Any]:
    """`signal` is anything with `.aborted` and `.add_event_listener('abort', fn)`."""

    async def gen():
        it = _aiter(src)
        finished = False
        aborted = asyncio.Event()
        if signal.aborted:
            aborted.set()
        else:
            signal.add_event_listener('abort', aborted.set)
        try:
            while True:
                if aborted.is_set():
                    raise AbortError()
                pull = asyncio.ensure_future(it.__anext__())
                stop = asyncio.ensure_future(aborted.wait())
                await asyncio.wait({pull, stop}, return_when=asyncio.FIRST_COMPLETED)
                stop.cancel()
                if not pull.done():
                    pull.cancel()
                    raise AbortError()
                try:
                    item = pull.result()
                except StopAsyncIteration:
                    finished = True
                    return
                yield item
        finally:
            if not finished:
                await _close_quietly(it)

    return gen()
