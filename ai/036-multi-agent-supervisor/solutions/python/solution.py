# Approach
# L1: loop: ask the router (on a deep copy of the state) for a worker name, stop on FINISH,
#     run the worker on a copy, append its message, merge its data and record the turn.
# L2: a worker's `handoff` picks the next worker directly (skipping the router); handoffs
#     are counted and capped by max_handoffs.
# L3: fan_out runs every worker concurrently with asyncio.gather(return_exceptions=True),
#     groups data values by key and resolves disagreements by confidence, majority or a
#     custom resolver; equal values (compared as JSON) are not conflicts.
import asyncio
import copy
import json

FINISH = 'FINISH'


def _same(a: Any, b: Any) -> bool:
    return json.dumps(a) == json.dumps(b)


class Supervisor:
    def __init__(self, opts: dict):
        workers = opts['workers']
        if not workers:
            raise Exception('a supervisor needs at least one worker')
        if FINISH in workers:
            raise Exception(f'"{FINISH}" is a reserved name')
        self._workers = workers
        self._router = opts['router']
        self._max_turns = 10 if opts.get('maxTurns') is None else opts['maxTurns']
        self._max_handoffs = 3 if opts.get('maxHandoffs') is None else opts['maxHandoffs']

    def _worker(self, name: str) -> Callable:
        if name not in self._workers:
            raise Exception(f'unknown worker "{name}"')
        return self._workers[name]

    async def run(self, task: str) -> dict:
        state = {'task': task, 'messages': [], 'data': {}}
        trace: List[str] = []
        handoffs = 0
        nxt = None  # set by a handoff; otherwise ask the router
        while True:
            name = nxt if nxt is not None else await self._router(copy.deepcopy(state))
            nxt = None
            if name == FINISH:
                return {'state': state, 'trace': trace, 'handoffs': handoffs}
            worker = self._worker(name)
            if len(trace) >= self._max_turns:
                raise MaxTurnsError(trace)
            out = await worker(copy.deepcopy(state))
            trace.append(name)
            state['messages'].append({'from': name, 'content': out['content']})
            state['data'].update(out.get('data') or {})
            handoff = out.get('handoff')
            if handoff is not None:
                if handoff != FINISH:
                    self._worker(handoff)  # fail fast on a bad name
                handoffs += 1
                if handoffs > self._max_handoffs:
                    raise HandoffLimitError(trace)
                nxt = handoff

    async def fan_out(self, task: str, worker_names: List[str], opts: dict = None) -> dict:
        if not worker_names:
            raise Exception('fan_out needs at least one worker')
        workers = [self._worker(n) for n in worker_names]
        base = {'task': task, 'messages': [], 'data': {}}

        async def call(w: Callable) -> Any:
            return await w(copy.deepcopy(base))

        settled = await asyncio.gather(*(call(w) for w in workers), return_exceptions=True)

        ok, errors = [], []
        for name, res in zip(worker_names, settled):
            if isinstance(res, BaseException):
                errors.append({'worker': name, 'error': str(res)})
            else:
                ok.append((name, res))
        if not ok:
            raise Exception('all workers failed: ' + ', '.join(e['worker'] for e in errors))

        by_key: Dict[str, List[dict]] = {}
        for name, out in ok:
            conf = out.get('confidence')
            for key, value in (out.get('data') or {}).items():
                by_key.setdefault(key, []).append(
                    {'worker': name, 'value': value, 'confidence': 0.5 if conf is None else conf})

        strategy = (opts or {}).get('strategy') or 'highest-confidence'
        data, conflicts = {}, []
        for key, candidates in by_key.items():
            if all(_same(c['value'], candidates[0]['value']) for c in candidates):
                data[key] = candidates[0]['value']
                continue
            chosen = _resolve(strategy, key, candidates)
            data[key] = chosen
            conflicts.append({'key': key, 'candidates': candidates, 'chosen': chosen})

        return {
            'content': '\n'.join(f"[{name}] {out['content']}" for name, out in ok),
            'data': data,
            'conflicts': conflicts,
            'errors': errors,
        }


def _resolve(strategy: Any, key: str, candidates: List[dict]) -> Any:
    if callable(strategy):
        return strategy(key, candidates)
    if strategy == 'highest-confidence':
        best = candidates[0]
        for c in candidates[1:]:
            if c['confidence'] > best['confidence']:  # strict: earliest wins ties
                best = c
        return best['value']
    # majority: biggest group of equal values; ties -> higher top confidence -> seen first
    groups: List[dict] = []
    for c in candidates:
        g = next((g for g in groups if _same(g['value'], c['value'])), None)
        if g:
            g['count'] += 1
            g['top'] = max(g['top'], c['confidence'])
        else:
            groups.append({'value': c['value'], 'count': 1, 'top': c['confidence']})
    best = groups[0]
    for g in groups[1:]:
        if (g['count'], g['top']) > (best['count'], best['top']):
            best = g
    return best['value']
