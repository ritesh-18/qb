# L1: record and replay: the first request for a key reads the upstream stream into a
#     chunk buffer; once it is done, later requests replay the buffer without the source.
# L2: one upstream read per key, shared by every concurrent reader: a background pump task
#     appends chunks and wakes the readers, each reader keeps its own position in the
#     buffer (a late joiner catches up first), and the pump runs to the end even if every
#     reader stops early.
# L3: on failure every reader gets the chunks before it and then the same error, and the
#     partial entry is dropped so the next request starts fresh; completed entries expire
#     ttlMs after they finished, live ones never do.

import asyncio
import time


class _Entry:
    def __init__(self):
        self.chunks = []
        self.state = "live"  # live | done | error
        self.error = None
        self.done_at = None
        self.task = None
        self.changed = None  # asyncio.Event, created on the running loop

    def wake(self):
        if self.changed is not None:
            self.changed.set()
            self.changed = None


class StreamCache:
    def __init__(self, opts: dict):
        self._source = opts["source"]
        self._key = opts.get("key") or (lambda p: p)
        self._now = opts.get("now") or (lambda: time.time() * 1000)
        ttl = opts.get("ttlMs")
        self._ttl_ms = math.inf if ttl is None else ttl
        self._entries = {}
        self._counters = {"hits": 0, "misses": 0, "shared": 0, "failures": 0}

    def stream(self, prompt: str) -> AsyncIterator[str]:
        k = self._key(prompt)
        entry = self._entries.get(k)
        if entry is not None and self._is_expired(entry):
            del self._entries[k]
            entry = None
        if entry is not None and entry.state == "done":
            self._counters["hits"] += 1
        elif entry is not None and entry.state == "live":
            self._counters["shared"] += 1
        else:
            self._counters["misses"] += 1
            entry = _Entry()
            self._entries[k] = entry
            self._start(k, prompt, entry)
        return self._read(k, prompt, entry)

    def stats(self) -> dict:
        return dict(self._counters)

    def size(self) -> int:
        for k in [k for k, e in self._entries.items() if self._is_expired(e)]:
            del self._entries[k]
        return sum(1 for e in self._entries.values() if e.state == "done")

    def clear(self) -> None:
        # Live streams keep running for their current readers; they just won't be found any more.
        self._entries.clear()

    def _is_expired(self, entry):
        return entry.state == "done" and self._now() - entry.done_at >= self._ttl_ms

    def _start(self, k, prompt, entry):
        """Start the pump as a task on the running loop (or on the first read if there is none yet)."""
        if entry.task is None:
            try:
                entry.task = asyncio.get_running_loop().create_task(self._pump(k, prompt, entry))
            except RuntimeError:
                pass

    async def _pump(self, k, prompt, entry):
        """Reads the upstream once, for everyone. Runs to the end even if every reader stops early."""
        try:
            async for chunk in self._source(prompt):
                entry.chunks.append(chunk)
                entry.wake()
            entry.state = "done"
            entry.done_at = self._now()
        except Exception as e:  # noqa: BLE001 - surfaced to every reader
            entry.state = "error"
            entry.error = e
            self._counters["failures"] += 1
            # Never cache a partial answer: the next request starts fresh.
            if self._entries.get(k) is entry:
                del self._entries[k]
        entry.wake()

    async def _read(self, k, prompt, entry):
        """Each reader has its own position in the shared chunk buffer."""
        self._start(k, prompt, entry)
        i = 0
        while True:
            while i < len(entry.chunks):
                yield entry.chunks[i]
                i += 1
            if entry.state == "done":
                return
            if entry.state == "error":
                raise entry.error
            if entry.changed is None:
                entry.changed = asyncio.Event()
            await entry.changed.wait()
