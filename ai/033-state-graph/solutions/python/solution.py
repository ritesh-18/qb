# Approach
# L1: StateGraph collects nodes and at most one outgoing edge per node; compile() validates
#     the entry edge and every edge target. invoke() deep-copies the input and walks the
#     edges, shallow-merging each node's partial update, with a maxSteps guard.
# L2: an edge is either static or conditional (router + optional path map). Keys that
#     have a reducer are combined with it instead of overwritten.
# L3: a checkpointer stores deep copies of {step, state, next}: one before the first node
#     and one after every node. resume() restarts from the latest (or a chosen) checkpoint,
#     so finished nodes are never run again.
import copy
import inspect

START = '__start__'
END = '__end__'


class GraphRecursionError(Exception):
    def __init__(self, limit: int):
        super().__init__(f'Graph exceeded maxSteps ({limit}) without reaching END')


async def _value(x: Any) -> Any:
    """Node functions may be sync or async; await only when needed."""
    return await x if inspect.isawaitable(x) else x


def append_reducer(current: Optional[List[Any]], update: Optional[List[Any]]) -> List[Any]:
    return list(current or []) + list(update or [])


class MemoryCheckpointer:
    def __init__(self):
        self._store: Dict[str, List[dict]] = {}

    def put(self, thread_id: str, cp: dict) -> None:
        self._store.setdefault(thread_id, []).append(copy.deepcopy(cp))

    def list(self, thread_id: str) -> List[dict]:
        return copy.deepcopy(self._store.get(thread_id, []))

    def clear(self, thread_id: str) -> None:
        self._store.pop(thread_id, None)


class StateGraph:
    def __init__(self, opts: dict = None):
        self._reducers = (opts or {}).get('reducers') or {}
        self._nodes: Dict[str, Callable] = {}
        self._edges: Dict[str, dict] = {}

    def add_node(self, name: str, fn: Callable[[Any], Any]) -> 'StateGraph':
        if name in (START, END):
            raise Exception(f'"{name}" is a reserved node name')
        if name in self._nodes:
            raise Exception(f'duplicate node "{name}"')
        self._nodes[name] = fn
        return self

    def add_edge(self, from_: str, to: str) -> 'StateGraph':
        self._set_edge(from_, {'kind': 'static', 'to': to})
        return self

    def add_conditional_edges(self, from_: str, router: Callable[[Any], str], path_map: Dict[str, str] = None) -> 'StateGraph':
        self._set_edge(from_, {'kind': 'conditional', 'router': router, 'pathMap': path_map})
        return self

    def _set_edge(self, from_: str, edge: dict) -> None:
        if from_ in self._edges:
            raise Exception(f'node "{from_}" already has an outgoing edge')
        self._edges[from_] = edge

    def compile(self, opts: dict = None) -> 'CompiledGraph':
        opts = opts or {}
        known = lambda n: n == END or n in self._nodes
        if START not in self._edges:
            raise Exception('graph has no entry: add an edge from START')
        for from_, edge in self._edges.items():
            if from_ != START and from_ not in self._nodes:
                raise Exception(f'unknown node "{from_}"')
            targets = [edge['to']] if edge['kind'] == 'static' else list((edge['pathMap'] or {}).values())
            for to in targets:
                if not known(to):
                    raise Exception(f'unknown node "{to}"')
        max_steps = opts.get('maxSteps')
        return CompiledGraph(dict(self._nodes), dict(self._edges), self._reducers,
                             opts.get('checkpointer'), 25 if max_steps is None else max_steps)


class CompiledGraph:
    def __init__(self, nodes=None, edges=None, reducers=None, checkpointer=None, max_steps=25):
        self._nodes = nodes or {}
        self._edges = edges or {}
        self._reducers = reducers or {}
        self._checkpointer = checkpointer
        self._max_steps = max_steps

    async def invoke(self, input: Any, opts: dict = None) -> Any:
        thread_id = (opts or {}).get('threadId')
        state = copy.deepcopy(input)
        first = self._next_after(START, state)
        if thread_id is not None:
            self._require_checkpointer().clear(thread_id)
            self._checkpointer.put(thread_id, {'step': 0, 'state': state, 'next': first})
        return await self._run(state, first, 0, thread_id)

    async def resume(self, thread_id: str, opts: dict = None) -> Any:
        from_step = (opts or {}).get('fromStep')
        history = self._require_checkpointer().list(thread_id)
        if not history:
            raise Exception(f'no checkpoint for thread "{thread_id}"')
        if from_step is None:
            cp = history[-1]
        else:
            cp = next((c for c in history if c['step'] == from_step), None)
            if cp is None:
                raise Exception(f'no checkpoint at step {from_step}')
            # Time travel: drop the later history; the run below rewrites it.
            self._checkpointer.clear(thread_id)
            for c in history:
                if c['step'] <= cp['step']:
                    self._checkpointer.put(thread_id, c)
        if cp['next'] == END:
            return cp['state']
        return await self._run(cp['state'], cp['next'], cp['step'], thread_id)

    def get_history(self, thread_id: str) -> List[dict]:
        return self._require_checkpointer().list(thread_id)

    async def _run(self, state: dict, node: str, step: int, thread_id: Optional[str]) -> dict:
        current = node
        while current != END:
            if step >= self._max_steps:
                raise GraphRecursionError(self._max_steps)
            update = await _value(self._nodes[current](copy.deepcopy(state)))
            state = self._merge(state, update or {})
            step += 1
            nxt = self._next_after(current, state)
            if thread_id is not None:
                self._checkpointer.put(thread_id, {'step': step, 'state': state, 'next': nxt})
            current = nxt
        return state

    def _merge(self, state: dict, update: dict) -> dict:
        out = dict(state)
        for key, value in update.items():
            reducer = self._reducers.get(key)
            out[key] = reducer(state.get(key), value) if reducer else value
        return out

    def _next_after(self, node: str, state: dict) -> str:
        edge = self._edges.get(node)
        if edge is None:
            raise Exception(f'node "{node}" has no outgoing edge')
        if edge['kind'] == 'static':
            return edge['to']
        key = edge['router'](state)
        target = edge['pathMap'].get(key) if edge['pathMap'] else key
        if target is None or (target != END and target not in self._nodes):
            raise Exception(f'router from "{node}" returned unknown node "{key}"')
        return target

    def _require_checkpointer(self):
        if self._checkpointer is None:
            raise Exception('this graph was compiled without a checkpointer')
        return self._checkpointer
