# L1: asyncio race. Start the primary as a task; after delay_ms (or as soon as the primary
#     fails) start the fallback too. First success wins; if both fail, raise an
#     ExceptionGroup-style error carrying both causes ("both attempts failed").
# L2: Hedger wraps the same race, aborts the loser through its signal, and counts
#     requests / hedges / winners / failures. stats() returns a fresh dict.
# L3: adaptive delay = nearest-rank percentile of the last `window` recorded latencies,
#     clamped to [minDelayMs, maxDelayMs], once at least minSamples are known.
import asyncio
import time


class AbortSignal:
    """Minimal stand-in for the DOM AbortSignal handed to each attempt."""

    def __init__(self):
        self.aborted = False
        self._listeners = []

    def add_event_listener(self, event, fn):
        if event == 'abort':
            self._listeners.append(fn)

    addEventListener = add_event_listener

    def abort(self):
        if self.aborted:
            return
        self.aborted = True
        for fn in self._listeners:
            fn()


class BothFailedError(Exception):
    def __init__(self, errors):
        super().__init__('both attempts failed')
        self.errors = errors


def _check_delay(delay_ms):
    if not isinstance(delay_ms, (int, float)) or not math.isfinite(delay_ms) or delay_ms < 0:
        raise ValueError('delayMs must be a finite number >= 0')


def _wall_ms():
    return int(time.time() * 1000)


async def _call(fn, signal):
    r = fn(signal)
    if asyncio.iscoroutine(r) or isinstance(r, asyncio.Future):
        r = await r
    return r


async def _race(primary, fallback, delay_ms, now):
    begin = now()
    signals = {'primary': AbortSignal(), 'fallback': AbortSignal()}
    attempts = {'primary': primary, 'fallback': fallback}
    tasks = {'primary': asyncio.ensure_future(_call(primary, signals['primary']))}
    errors = {}
    timer = asyncio.ensure_future(asyncio.sleep(delay_ms / 1000))

    while True:
        waiting = set(tasks.values())
        if 'fallback' not in tasks:
            waiting.add(timer)
        done, _ = await asyncio.wait(waiting, return_when=asyncio.FIRST_COMPLETED)

        start_fallback = timer in done
        for who, task in list(tasks.items()):
            if task not in done or who in errors:
                continue
            if task.exception() is None:
                timer.cancel()
                loser = 'fallback' if who == 'primary' else 'primary'
                signals[loser].abort()
                if loser in tasks:
                    tasks[loser].cancel()
                return {'value': task.result(), 'winner': who,
                        'hedged': 'fallback' in tasks, 'latencyMs': now() - begin}
            errors[who] = task.exception()
            if who == 'primary':
                start_fallback = True  # primary failed early: don't wait for the delay

        if start_fallback and 'fallback' not in tasks:
            timer.cancel()
            tasks['fallback'] = asyncio.ensure_future(_call(attempts['fallback'], signals['fallback']))
        elif len(errors) == len(tasks) == 2:
            raise BothFailedError([errors['primary'], errors['fallback']])


async def hedged_request(primary, fallback, delay_ms):  # L1
    _check_delay(delay_ms)
    result = await _race(primary, fallback, delay_ms, _wall_ms)
    return result['value']


class Hedger:  # L2, L3
    def __init__(self, opts):
        _check_delay(opts.get('delayMs'))
        self._delay_ms = opts['delayMs']
        self._now = opts.get('now') or _wall_ms
        self._samples = deque()
        self._stats = {'requests': 0, 'hedged': 0, 'primaryWins': 0, 'fallbackWins': 0, 'failures': 0}
        self._adaptive = None
        if opts.get('adaptive') is not None:
            a = {'percentile': 95, 'window': 100, 'minSamples': 20, 'minDelayMs': 0, 'maxDelayMs': math.inf}
            a.update({k: v for k, v in opts['adaptive'].items() if v is not None})
            if not 0 < a['percentile'] <= 100:
                raise ValueError('percentile must be in (0, 100]')
            if a['window'] < 1 or a['minSamples'] < 1:
                raise ValueError('window and minSamples must be >= 1')
            self._adaptive = a

    async def run(self, primary, fallback):
        self._stats['requests'] += 1
        fallback_called = False

        def tracked_fallback(signal):
            nonlocal fallback_called
            fallback_called = True
            return fallback(signal)

        try:
            r = await _race(primary, tracked_fallback, self.current_delay(), self._now)
        except BothFailedError:
            if fallback_called:
                self._stats['hedged'] += 1
            self._stats['failures'] += 1
            raise
        if r['hedged']:
            self._stats['hedged'] += 1
        self._stats['primaryWins' if r['winner'] == 'primary' else 'fallbackWins'] += 1
        # A fallback win only gives a lower bound on the primary's latency; record it anyway.
        self._record(r['latencyMs'])
        return r

    def stats(self):
        return dict(self._stats)

    def current_delay(self):
        a = self._adaptive
        if a is None or len(self._samples) < a['minSamples']:
            return self._delay_ms
        ordered = sorted(self._samples)
        rank = math.ceil(a['percentile'] / 100 * len(ordered)) - 1
        value = ordered[min(len(ordered) - 1, max(0, rank))]
        return min(a['maxDelayMs'], max(a['minDelayMs'], value))

    def record_latency(self, ms):
        self._record(ms)

    def _record(self, ms):
        if self._adaptive is None:
            return
        self._samples.append(ms)
        if len(self._samples) > self._adaptive['window']:
            self._samples.popleft()
