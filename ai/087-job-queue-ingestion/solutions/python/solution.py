# L1: a FIFO of waiting jobs worked off by `concurrency` asyncio workers; drain() runs the
#     workers until nothing is waiting or in flight.
# L2: each job retries up to maxAttempts with backoff (default 100 * 2^(attempt-1) ms, the
#     worker keeps its slot while it sleeps); the last failure lands in a dead-letter queue,
#     and retryDeadLetters() puts those jobs back with fresh attempts.
# L3: idempotency by content hash (sha256 by default): content that is queued, running or
#     already done is skipped; progress() counts every state and listeners get a snapshot
#     on every change.

import asyncio
import hashlib


def _sha256(s):
    return hashlib.sha256(s.encode("utf-8")).hexdigest()


class IngestionQueue:
    def __init__(self, opts: dict):
        concurrency = opts["concurrency"]
        if concurrency != int(concurrency) or concurrency < 1:
            raise ValueError("concurrency must be >= 1")
        max_attempts = opts.get("maxAttempts")
        max_attempts = 3 if max_attempts is None else max_attempts
        if max_attempts != int(max_attempts) or max_attempts < 1:
            raise ValueError("maxAttempts must be >= 1")
        self._process = opts["process"]
        self._concurrency = int(concurrency)
        self._max_attempts = int(max_attempts)
        self._backoff_ms = opts.get("backoffMs") or (lambda a: 100 * 2 ** (a - 1))
        self._sleep = opts.get("sleep") or self._default_sleep
        self._hash = opts.get("hash") or _sha256
        self._waiting = deque()  # (doc, key)
        self._in_flight = 0
        self._succeeded = 0
        self._skipped = 0
        self._dlq = []  # {"doc", "error", "attempts", "key"}
        self._active = set()  # hashes queued or in flight
        self._done = set()  # hashes processed successfully
        self._listeners = []

    @staticmethod
    async def _default_sleep(ms):
        await asyncio.sleep(ms / 1000)

    def enqueue(self, doc: dict) -> str:
        key = self._hash(doc["content"])
        # Idempotency: same content already waiting, running or done -> skip.
        if key in self._active or key in self._done:
            self._skipped += 1
            self._emit()
            return "duplicate"
        self._active.add(key)
        self._waiting.append((doc, key))
        self._emit()
        return "queued"

    async def drain(self) -> None:
        async def worker():
            while self._waiting:
                job = self._waiting.popleft()
                self._in_flight += 1
                self._emit()
                await self._run(job)

        await asyncio.gather(*(worker() for _ in range(self._concurrency)))

    def dead_letters(self) -> List[dict]:
        return [{"doc": d["doc"], "error": d["error"], "attempts": d["attempts"]} for d in self._dlq]

    def retry_dead_letters(self) -> int:
        items, self._dlq = self._dlq, []
        for d in items:
            self._active.add(d["key"])
            self._waiting.append((d["doc"], d["key"]))
        self._emit()
        return len(items)

    def progress(self) -> dict:
        queued = len(self._waiting)
        failed = len(self._dlq)
        return {
            "total": queued + self._in_flight + self._succeeded + failed,
            "queued": queued,
            "inFlight": self._in_flight,
            "succeeded": self._succeeded,
            "failed": failed,
            "skipped": self._skipped,
        }

    def on_progress(self, listener: Callable[[dict], None]) -> Callable[[], None]:
        self._listeners.append(listener)

        def off():
            if listener in self._listeners:
                self._listeners.remove(listener)

        return off

    def _emit(self):
        if not self._listeners:
            return
        p = self.progress()
        for listener in list(self._listeners):
            listener(dict(p))

    async def _run(self, job):
        doc, key = job
        attempt = 1
        while True:
            try:
                await self._process(doc, attempt)
                self._succeeded += 1
                self._done.add(key)
                break
            except Exception as e:  # noqa: BLE001 - any failure is retried
                if attempt >= self._max_attempts:
                    self._dlq.append({"doc": doc, "error": str(e), "attempts": attempt, "key": key})
                    break
                # The worker keeps its slot while it backs off.
                await self._sleep(self._backoff_ms(attempt))
                attempt += 1
        self._active.discard(key)
        self._in_flight -= 1
        self._emit()
