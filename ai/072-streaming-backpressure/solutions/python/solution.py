# Streaming with backpressure, built on asyncio futures.
# L1: a buffer (deque) plus a queue of waiting consumers; push() hands an item straight to a waiting
#     consumer or buffers it; end() wakes waiting consumers with "done". The buffer is its own async
#     iterator (one consumer only). from_producer runs the producer as a task and ends/fails the stream.
# L2: with a high-water mark, a push into a full buffer parks on a future (a "pause") until the
#     consumer makes room; each pull refills the buffer from the parked pushes, in order.
# L3: cancel() drops the buffer, rejects parked pushes with CancelledError, wakes consumers with done,
#     sets the abort signal seen by the producer and calls on_cancel once. A producer error is raised
#     to the consumer only after the buffered items are drained. Stopping iteration early (aclose) cancels.
import asyncio


class StreamCancelled(Exception):
    """Raised by push() on a cancelled stream; carries the provided CancelledError(reason)."""

    def __init__(self, reason=None):
        super().__init__('stream cancelled')
        self.reason = reason
        self.error = CancelledError(reason)


class AbortSignal:
    """Minimal abort signal handed to producers."""

    def __init__(self):
        self.aborted = False
        self.reason = None
        self._listeners = []

    def add_event_listener(self, event: str, fn: Callable[[], Any]) -> None:
        if event == 'abort':
            self._listeners.append(fn)

    def _abort(self, reason) -> None:
        if self.aborted:
            return
        self.aborted, self.reason = True, reason
        for fn in self._listeners:
            fn()


_DONE = object()


class StreamBuffer:
    def __init__(self, opts: dict = None):
        opts = opts or {}
        hwm = opts.get('highWaterMark', math.inf)
        if hwm != math.inf and (hwm != int(hwm) or hwm < 1):
            raise ValueError('highWaterMark must be an integer >= 1')
        self._hwm = hwm
        self._on_cancel = opts.get('onCancel')
        self._signal = AbortSignal()
        self._buf = deque()
        self._push_waiters = deque()  # (item, future)
        self._pull_waiters = deque()  # future resolving to an item or _DONE
        self._state = 'open'
        self._error = None
        self._error_delivered = False
        self._iterated = False
        self._pushed = self._pulled = self._pauses = 0

    @staticmethod
    def from_producer(produce: Callable[[Callable[[Any], Awaitable[None]], AbortSignal], Awaitable[None]],
                      opts: dict = None) -> 'StreamBuffer':
        s = StreamBuffer(opts)

        async def drive():
            try:
                await produce(s.push, s.signal)
            except Exception as e:  # noqa: BLE001 - any producer failure fails the stream
                if s._state == 'open':
                    s.fail(e)
            else:
                s.end()

        s._task = asyncio.ensure_future(drive())
        return s

    @property
    def state(self) -> str:
        return self._state

    @property
    def signal(self) -> AbortSignal:
        return self._signal

    @property
    def paused(self) -> bool:
        return len(self._push_waiters) > 0

    def stats(self) -> dict:
        return {'pushed': self._pushed, 'pulled': self._pulled, 'pauses': self._pauses, 'buffered': len(self._buf)}

    def push(self, item: Any) -> 'asyncio.Future[None]':
        """Checks run right away; the returned future resolves once the item is accepted."""
        fut = asyncio.get_event_loop().create_future()
        if self._state == 'cancelled':
            fut.set_exception(StreamCancelled(self._signal.reason))
            return fut
        if self._state != 'open':
            fut.set_exception(RuntimeError('stream already ended'))
            return fut
        self._pushed += 1
        if self._pull_waiters:
            # A consumer is already waiting: hand the item over directly.
            self._pulled += 1
            self._pull_waiters.popleft().set_result(item)
            fut.set_result(None)
        elif len(self._buf) < self._hwm and not self._push_waiters:
            self._buf.append(item)
            fut.set_result(None)
        else:
            # Backpressure: the producer waits until the consumer makes room.
            self._pauses += 1
            self._push_waiters.append((item, fut))
        return fut

    def end(self) -> None:
        if self._state != 'open':
            return
        self._state = 'ended'
        self._settle_pullers()

    def fail(self, err: Any) -> None:
        if self._state != 'open':
            return
        self._state = 'failed'
        self._error = err
        self._settle_pullers()

    def cancel(self, reason: str = 'cancelled') -> None:
        if self._state == 'cancelled':
            return
        was_open = self._state == 'open'
        self._state = 'cancelled'
        self._buf.clear()
        while self._push_waiters:
            _, fut = self._push_waiters.popleft()
            fut.set_exception(StreamCancelled(reason))
        while self._pull_waiters:
            self._pull_waiters.popleft().set_result(_DONE)
        if was_open:
            # Propagate upstream: abort the producer's signal and tell the owner.
            self._signal._abort(reason)
            if self._on_cancel:
                self._on_cancel(reason)

    # ---------- async iteration (single consumer) ----------

    def __aiter__(self) -> 'StreamBuffer':
        if self._iterated:
            raise RuntimeError('stream already has a consumer')
        self._iterated = True
        return self

    async def __anext__(self) -> Any:
        if self._buf:
            item = self._buf.popleft()
            self._pulled += 1
            self._refill()
            return item
        if self._state == 'open':
            fut = asyncio.get_event_loop().create_future()
            self._pull_waiters.append(fut)
            item = await fut
            if item is not _DONE:
                return item
        self._finish()

    async def aclose(self) -> None:
        """The consumer stopped early (use `async with contextlib.aclosing(stream)` around a loop
        that may break): cancel an open stream."""
        if self._state == 'open':
            self.cancel('consumer stopped')

    def _refill(self) -> None:
        """Move parked pushes into the buffer while there is room."""
        while self._push_waiters and len(self._buf) < self._hwm:
            item, fut = self._push_waiters.popleft()
            self._buf.append(item)
            fut.set_result(None)

    def _finish(self) -> None:
        if self._state == 'failed' and not self._error_delivered:
            self._error_delivered = True
            raise self._error
        raise StopAsyncIteration

    def _settle_pullers(self) -> None:
        """After end/fail, waiting consumers can only be waiting on an empty buffer."""
        while self._pull_waiters:
            fut = self._pull_waiters.popleft()
            if self._state == 'failed' and not self._error_delivered:
                self._error_delivered = True
                fut.set_exception(self._error)
            else:
                fut.set_result(_DONE)
