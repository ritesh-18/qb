# Approach
# L1: retry loop per provider: call, and on a retryable error (408/429/5xx or a timeout)
#     sleep an "equal jitter" exponential backoff and try again; non-retryable errors are
#     re-raised unchanged; after the last attempt raise LlmUnavailableError(errors).
# L2: an HttpError's retryAfterMs replaces the backoff (or ends this provider when it is
#     above max_retry_after_ms). Each attempt gets its own abort signal and, with
#     timeout_ms, is bounded by asyncio.wait_for; a timeout aborts the signal and counts as
#     a retryable TimeoutError.
# L3: providers form a fallback chain. An optional per-provider circuit breaker counts
#     consecutive retryable failures, opens at the threshold, is skipped while open and
#     allows exactly one trial call once the cooldown has passed (half-open).
import asyncio
import random as _random
import time


class Signal:
    """A minimal AbortSignal handed to provider.call."""

    def __init__(self):
        self.aborted = False

    def abort(self) -> None:
        self.aborted = True


def is_retryable(err: Any) -> bool:
    if isinstance(err, (TimeoutError, asyncio.TimeoutError)):
        return True
    status = getattr(err, 'status', None)
    if isinstance(status, int) and not isinstance(status, bool):
        return status in (408, 429) or status >= 500
    return False


class ResilientLlmClient:
    def __init__(self, opts: dict):
        if not opts.get('providers'):
            raise ValueError('at least one provider is required')
        get = lambda k, d: d if opts.get(k) is None else opts[k]
        self._providers = opts['providers']
        self._sleep = opts['sleep']
        self._random = get('random', _random.random)
        self._max_retries = get('maxRetries', 3)
        self._base_delay = get('baseDelayMs', 100)
        self._max_delay = get('maxDelayMs', 10_000)
        self._max_retry_after = get('maxRetryAfterMs', 60_000)
        self._timeout_ms = opts.get('timeoutMs')
        self._now = get('now', lambda: int(time.time() * 1000))
        self._breaker = opts.get('breaker')
        self._breakers = {p['name']: {'failures': 0, 'openedAt': None} for p in self._providers}

    def backoff_delay(self, attempt: int) -> int:
        """Equal jitter: half of the capped exponential delay is fixed, half is random."""
        cap = min(self._max_delay, self._base_delay * 2 ** attempt)
        return math.floor(cap / 2 + self._random() * (cap / 2))

    def breaker_state(self, name: str) -> str:
        b = self._breakers.get(name)
        if b is None:
            raise ValueError(f'unknown provider: {name}')
        if b['openedAt'] is None:
            return 'closed'
        return 'half-open' if self._now() - b['openedAt'] >= self._breaker['cooldownMs'] else 'open'

    async def complete(self, prompt: str) -> dict:
        errors: List[Exception] = []
        attempts = 0
        for provider in self._providers:
            name = provider['name']
            b = self._breakers[name]
            state = self.breaker_state(name) if self._breaker else 'closed'
            if state == 'open':
                errors.append(Exception(f'circuit open for {name}'))
                continue
            max_attempts = 1 if state == 'half-open' else self._max_retries + 1  # half-open: one trial

            for attempt in range(max_attempts):
                attempts += 1
                try:
                    text = await self._attempt(provider, prompt)
                    b['failures'], b['openedAt'] = 0, None
                    return {'text': text, 'provider': name, 'attempts': attempts}
                except Exception as err:
                    if not is_retryable(err):
                        raise  # a bad request fails the same way everywhere
                    errors.append(err)
                    if self._breaker:
                        b['failures'] += 1
                        if state == 'half-open' or b['failures'] >= self._breaker['failureThreshold']:
                            b['openedAt'] = self._now()
                            break  # stop hammering this provider
                    if attempt == max_attempts - 1:
                        break
                    retry_after = getattr(err, 'retryAfterMs', None)
                    if retry_after is not None:
                        if retry_after > self._max_retry_after:
                            break  # too long: fall back instead of waiting
                        await self._sleep(max(0, retry_after))
                    else:
                        await self._sleep(self.backoff_delay(attempt))
        raise LlmUnavailableError(errors)

    async def _attempt(self, provider: dict, prompt: str) -> str:
        signal = Signal()
        call = provider['call'](prompt, signal)
        if self._timeout_ms is None:
            return await call
        try:
            return await asyncio.wait_for(call, self._timeout_ms / 1000)
        except asyncio.TimeoutError:
            signal.abort()  # tell the provider to stop the HTTP request
            raise TimeoutError(f'timed out after {self._timeout_ms}ms')
