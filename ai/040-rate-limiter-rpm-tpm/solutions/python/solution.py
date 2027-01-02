# Approach
# L1: sliding-window log: a deque of grants, oldest first. Each call first drops grants
#     with at + window <= now, then grants if fewer than rpm remain. O(1) amortised.
# L2: keep a running token total next to the deque so the tpm check is O(1). reconcile()
#     swaps an entry's estimate for the real count; wait_time_ms() walks the log to find
#     when enough requests/tokens will have left the window.
# L3: one limiter per model; per-tenant FIFO queues (dict keeps first-submit order) served
#     round-robin from a cursor that persists between pump() calls. submit() returns a
#     Future that pump() resolves with the lease.
from concurrent.futures import Future


class RpmTpmLimiter:
    def __init__(self, opts: dict):
        rpm, tpm = opts.get('rpm'), opts.get('tpm')
        if not (isinstance(rpm, (int, float)) and rpm > 0):
            raise ValueError('rpm must be positive')
        if tpm is not None and not tpm > 0:
            raise ValueError('tpm must be positive')
        self._rpm = rpm
        self._tpm = math.inf if tpm is None else tpm
        self._now = opts['now']
        self._window = opts.get('windowMs') or 60_000
        self._entries: deque = deque()  # dicts {id, at, tokens, reconciled}, oldest first
        self._used = 0  # running token total of _entries
        self._next_id = 1

    def _check(self, tokens: int) -> None:
        if tokens < 0:
            raise ValueError('estimatedTokens must be >= 0')
        if tokens > self._tpm:
            raise ValueError(f'request of {tokens} tokens can never fit tpm {self._tpm}')

    def _prune(self) -> int:
        now = self._now()
        entries = self._entries
        while entries and entries[0]['at'] + self._window <= now:
            self._used -= entries.popleft()['tokens']
        return now

    def try_acquire(self, estimated_tokens: int = 0) -> Optional[dict]:
        self._check(estimated_tokens)
        now = self._prune()
        if len(self._entries) >= self._rpm or self._used + estimated_tokens > self._tpm:
            return None
        lease = {'id': self._next_id, 'at': now, 'estimatedTokens': estimated_tokens}
        self._next_id += 1
        self._entries.append({'id': lease['id'], 'at': now, 'tokens': estimated_tokens, 'reconciled': False})
        self._used += estimated_tokens
        return lease

    def usage(self) -> dict:
        self._prune()
        return {'requests': len(self._entries), 'tokens': self._used}

    def reconcile(self, lease: dict, actual_tokens: int) -> None:
        if actual_tokens < 0:
            raise ValueError('actualTokens must be >= 0')
        self._prune()
        e = next((x for x in self._entries if x['id'] == lease['id']), None)
        if e is None:
            return  # already outside the window: it no longer counts anyway
        if e['reconciled']:
            raise Exception(f"lease {lease['id']} already reconciled")
        self._used += actual_tokens - e['tokens']
        e['tokens'] = actual_tokens
        e['reconciled'] = True

    def wait_time_ms(self, estimated_tokens: int = 0) -> int:
        self._check(estimated_tokens)
        now = self._prune()
        wait = 0
        if len(self._entries) >= self._rpm:
            e = self._entries[len(self._entries) - self._rpm]  # the grant that frees our slot
            wait = e['at'] + self._window - now
        excess = self._used + estimated_tokens - self._tpm
        for e in self._entries:
            if excess <= 0:
                break
            excess -= e['tokens']
            if excess <= 0:
                wait = max(wait, e['at'] + self._window - now)
        return wait


class FairScheduler:
    def __init__(self, opts: dict):
        self._limits = opts['limits']
        self._limiters = {
            model: RpmTpmLimiter({**l, 'now': opts['now'], 'windowMs': opts.get('windowMs')})
            for model, l in self._limits.items()
        }
        self._queues: Dict[str, deque] = {}  # insertion order = tenant order
        self._cursor = 0

    def submit(self, tenant: str, model: str, estimated_tokens: int) -> 'Future':
        fut: Future = Future()  # like a Promise: errors are delivered through the future
        limits = self._limits.get(model)
        if limits is None:
            fut.set_exception(Exception(f'unknown model: {model}'))
            return fut
        if limits.get('tpm') is not None and estimated_tokens > limits['tpm']:
            fut.set_exception(ValueError(f'request can never fit tpm for {model}'))
            return fut
        self._queues.setdefault(tenant, deque()).append((model, estimated_tokens, fut))
        return fut

    def pump(self) -> List[dict]:
        grants = []
        tenants = list(self._queues)
        n = len(tenants)
        while True:
            granted = False
            for step in range(n):
                idx = (self._cursor + step) % n
                tenant = tenants[idx]
                queue = self._queues[tenant]
                if not queue:
                    continue
                model, tokens, fut = queue[0]
                lease = self._limiters[model].try_acquire(tokens)
                if lease is None:
                    continue  # FIFO per tenant: its oldest request must go first
                queue.popleft()
                fut.set_result(lease)
                grants.append({'tenant': tenant, 'model': model, 'lease': lease})
                self._cursor = (idx + 1) % n
                granted = True
                break
            if not granted:
                return grants

    def reconcile(self, model: str, lease: dict, actual_tokens: int) -> None:
        limiter = self._limiters.get(model)
        if limiter is None:
            raise Exception(f'unknown model: {model}')
        limiter.reconcile(lease, actual_tokens)

    def queue_length(self, tenant: str = None) -> int:
        if tenant is not None:
            return len(self._queues.get(tenant, ()))
        return sum(len(q) for q in self._queues.values())
