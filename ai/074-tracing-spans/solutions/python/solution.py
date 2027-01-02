# Tracing spans for an LLM app.
# L1: each span reads the injected clock on start/end; the tracer keeps spans in start order, a by-id
#     index and a parent -> children list. run() wraps a (possibly async) callback in a span.
# L2: attributes are a dict frozen once the span ends; record_llm prices tokens per 1M from the
#     pricing table (unknown model is an error, never $0); record_error marks the span and keeps it.
# L3: export_tree recurses from the roots; slowest_path greedily follows the longest ended child;
#     self_time subtracts the union of (clipped) child intervals so parallel children count once;
#     totals sums token and cost attributes over the subtree.
import inspect


class Span:
    def __init__(self, tracer: 'Tracer', id: str, name: str, parent_id: Optional[str], start_time: float):
        self._tracer = tracer
        self.id = id
        self.name = name
        self.parent_id = parent_id
        self.start_time = start_time
        self.end_time = None
        self.status = 'unset'
        self._attrs = {}

    @property
    def duration(self) -> Optional[float]:
        return None if self.end_time is None else self.end_time - self.start_time

    @property
    def attributes(self) -> Dict[str, Any]:
        return dict(self._attrs)

    def child(self, name: str) -> 'Span':
        return self._tracer.start_span(name, self)

    def end(self) -> None:
        if self.end_time is not None:
            raise RuntimeError(f'span {self.id} already ended')
        self.end_time = self._tracer._now()
        if self.status == 'unset':
            self.status = 'ok'

    # ---------- L2 ----------

    def set_attribute(self, key: str, value: Any) -> 'Span':
        if self.end_time is not None:
            raise RuntimeError(f'span {self.id} has ended')
        self._attrs[key] = value
        return self

    def set_attributes(self, attrs: Dict[str, Any]) -> 'Span':
        for k, v in attrs.items():
            self.set_attribute(k, v)
        return self

    def record_llm(self, usage: dict) -> 'Span':
        model, tokens_in, tokens_out = usage['model'], usage['inputTokens'], usage['outputTokens']
        for n in (tokens_in, tokens_out):
            if n != int(n) or n < 0:
                raise ValueError('token counts must be non-negative integers')
        price = self._tracer._price_of(model)
        # Missing prices must be loud: silently counting $0 is a classic cost-report bug.
        if price is None:
            raise RuntimeError(f'no pricing for model {model}')
        cost = (tokens_in * price['inputPer1M'] + tokens_out * price['outputPer1M']) / 1_000_000
        return self.set_attributes({
            'llm.model': model,
            'llm.input_tokens': int(tokens_in),
            'llm.output_tokens': int(tokens_out),
            'llm.cost_usd': cost,
        })

    def record_error(self, err: Any) -> 'Span':
        if isinstance(err, BaseException):
            kind, message = type(err).__name__, str(err)
        else:
            kind, message = 'Error', str(err)
        self.set_attributes({'error.type': kind, 'error.message': message})
        self.status = 'error'
        return self


class Tracer:
    def __init__(self, opts: dict):
        self._opts = opts
        self._all = []
        self._by_id = {}
        self._children = defaultdict(list)

    def _now(self) -> float:
        return self._opts['now']()

    def _price_of(self, model: str) -> Optional[dict]:
        return (self._opts.get('pricing') or {}).get(model)

    def start_span(self, name: str, parent: Span = None) -> Span:
        span = Span(self, f'span-{len(self._all) + 1}', name, parent.id if parent else None, self._now())
        self._all.append(span)
        self._by_id[span.id] = span
        if parent is not None:
            self._children[parent.id].append(span)
        return span

    async def run(self, name: str, fn: Callable[[Span], Any], parent: Span = None) -> Any:
        span = self.start_span(name, parent)
        try:
            result = fn(span)
            if inspect.isawaitable(result):
                result = await result
            return result
        except Exception as e:
            span.record_error(e)
            raise
        finally:
            if span.end_time is None:
                span.end()

    def spans(self) -> List[Span]:
        return list(self._all)

    def get_span(self, id: str) -> Optional[Span]:
        return self._by_id.get(id)

    # ---------- L3 ----------

    def export_tree(self) -> List[dict]:
        def to_node(s: Span) -> dict:
            return {
                'id': s.id,
                'name': s.name,
                'duration': s.duration,
                'status': s.status,
                'attributes': s.attributes,
                'children': [to_node(c) for c in self._children[s.id]],
            }

        return [to_node(s) for s in self._all if s.parent_id is None]

    def slowest_path(self, root_id: str) -> List[str]:
        cur = self._must_get(root_id)
        if cur.duration is None:
            raise RuntimeError(f'span {root_id} is still open')
        path = [cur.name]
        while True:
            best = None
            for c in self._children[cur.id]:
                # Strict > keeps the earliest child on ties; open children are ignored.
                if c.duration is not None and (best is None or c.duration > best.duration):
                    best = c
            if best is None:
                return path
            path.append(best.name)
            cur = best

    def self_time(self, id: str) -> float:
        """Time in this span and not in any child; overlapping (parallel) children are merged."""
        s = self._must_get(id)
        if s.end_time is None:
            raise RuntimeError(f'span {id} is still open')
        intervals = sorted(
            (max(c.start_time, s.start_time), min(s.end_time if c.end_time is None else c.end_time, s.end_time))
            for c in self._children[id]
        )
        covered = 0
        cur_start = cur_end = None
        for a, b in intervals:
            if b <= a:
                continue
            if cur_end is None or a > cur_end:
                if cur_end is not None:
                    covered += cur_end - cur_start
                cur_start, cur_end = a, b
            else:
                cur_end = max(cur_end, b)
        if cur_end is not None:
            covered += cur_end - cur_start
        return s.duration - covered

    def totals(self, root_id: str) -> dict:
        totals = {'inputTokens': 0, 'outputTokens': 0, 'costUsd': 0}
        stack = [self._must_get(root_id)]
        while stack:
            s = stack.pop()
            totals['inputTokens'] += s._attrs.get('llm.input_tokens', 0)
            totals['outputTokens'] += s._attrs.get('llm.output_tokens', 0)
            totals['costUsd'] += s._attrs.get('llm.cost_usd', 0)
            stack.extend(self._children[s.id])
        return totals

    def _must_get(self, id: str) -> Span:
        s = self._by_id.get(id)
        if s is None:
            raise LookupError(f'unknown span {id}')
        return s
