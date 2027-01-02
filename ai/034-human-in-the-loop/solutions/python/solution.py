# Approach
# L1: run the node list in order; before a node named in interrupt_before, store
#     {index, state, since} for the thread and return "interrupted". resume() with approve
#     continues from that index without interrupting before the same node again.
# L2: edit shallow-merges the patch first; reject skips the rest and runs on_reject.
# L3: an approval older than timeout_ms expires (the decision is ignored); every interrupt
#     and decision is appended to a per-thread audit log, returned as copies.
import copy
import inspect
import time


async def _value(x: Any) -> Any:
    """Node functions may be sync or async; await only when needed."""
    return await x if inspect.isawaitable(x) else x


class ApprovalWorkflow:
    def __init__(self, opts: dict):
        names = set()
        for n in opts['nodes']:
            if n['name'] in names:
                raise Exception(f"duplicate node \"{n['name']}\"")
            names.add(n['name'])
        for n in opts.get('interruptBefore') or []:
            if n not in names:
                raise Exception(f'unknown node "{n}" in interruptBefore')
        self._nodes = list(opts['nodes'])
        self._interrupt_before = set(opts.get('interruptBefore') or [])
        self._on_reject = opts.get('onReject')
        self._now = opts.get('now') or (lambda: int(time.time() * 1000))
        self._timeout_ms = opts.get('timeoutMs')
        self._pending: Dict[str, dict] = {}  # insertion order = order paused
        self._log: Dict[str, List[dict]] = {}

    async def start(self, thread_id: str, input: Any) -> Any:
        if thread_id in self._pending:
            raise Exception(f'thread "{thread_id}" is already waiting for approval')
        return await self._run_from(thread_id, 0, copy.deepcopy(input), False)

    async def resume(self, thread_id: str, decision: Any) -> Any:
        p = self._pending.get(thread_id)
        if p is None:
            raise Exception(f'no pending approval for thread "{thread_id}"')
        node = self._nodes[p['index']]['name']
        if self._is_expired(p):
            return await self._expire(thread_id, p)

        del self._pending[thread_id]
        base = {'threadId': thread_id, 'node': node}
        if decision.get('actor') is not None:
            base['actor'] = decision['actor']
        reason = decision.get('reason')

        if decision['type'] == 'reject':
            self._record(dict(base, action='reject', **({'reason': reason} if reason is not None else {})))
            state = await self._run_reject_path(p['state'])
            result = {'status': 'rejected', 'state': state, 'node': node}
            if reason is not None:
                result['reason'] = reason
            return result

        state = p['state']
        if decision['type'] == 'edit':
            self._record(dict(base, action='edit', patch=copy.deepcopy(decision['patch'])))
            state = {**state, **decision['patch']}
        else:
            self._record(dict(base, action='approve'))
        return await self._run_from(thread_id, p['index'], state, True)

    def get_pending(self, thread_id: str) -> Optional[dict]:
        p = self._pending.get(thread_id)
        if p is None:
            return None
        return {'node': self._nodes[p['index']]['name'], 'state': copy.deepcopy(p['state']), 'since': p['since']}

    async def expire_stale(self) -> List[str]:
        expired = []
        for thread_id, p in list(self._pending.items()):
            if self._is_expired(p):
                await self._expire(thread_id, p)
                expired.append(thread_id)
        return expired

    def audit(self, thread_id: str) -> List[dict]:
        return copy.deepcopy(self._log.get(thread_id, []))

    async def _run_from(self, thread_id: str, start: int, state: dict, approved_first: bool) -> dict:
        for i in range(start, len(self._nodes)):
            node = self._nodes[i]
            if node['name'] in self._interrupt_before and not (approved_first and i == start):
                self._pending[thread_id] = {'index': i, 'state': state, 'since': self._now()}
                self._record({'threadId': thread_id, 'node': node['name'], 'action': 'interrupt'})
                return {'status': 'interrupted', 'state': copy.deepcopy(state), 'node': node['name']}
            state = {**state, **(await _value(node['run'](copy.deepcopy(state))) or {})}
        return {'status': 'done', 'state': state}

    async def _run_reject_path(self, state: dict) -> dict:
        if not self._on_reject:
            return state
        return {**state, **(await _value(self._on_reject['run'](copy.deepcopy(state))) or {})}

    def _is_expired(self, p: dict) -> bool:
        return self._timeout_ms is not None and self._now() - p['since'] > self._timeout_ms

    async def _expire(self, thread_id: str, p: dict) -> dict:
        self._pending.pop(thread_id, None)
        node = self._nodes[p['index']]['name']
        self._record({'threadId': thread_id, 'node': node, 'action': 'expire', 'reason': 'timeout'})
        state = await self._run_reject_path(p['state'])
        return {'status': 'expired', 'state': state, 'node': node}

    def _record(self, entry: dict) -> None:
        self._log.setdefault(entry['threadId'], []).append({'at': self._now(), **entry})
