# Approach
# L1: brute force. Each record keeps its original vector (for get/toJSON) plus a unit-length
#     float32 copy, so a search is one dot product per record. Sort by (-score, id).
#     Vectors and metadata are copied on the way in and out.
# L2: a filter is an AND over fields; each condition is a value ($eq shorthand) or an
#     operator object. Missing fields only match $ne; range operators need matching types.
#     The filter runs before top-k.
# L3: records live in a dict per namespace (empty namespaces are removed); JSON stores
#     version 1, dim and the original vectors.
import json as _json
import operator
from array import array

DEFAULT_NS = 'default'
FORMAT_VERSION = 1
_OPS = {'$eq', '$ne', '$in', '$gt', '$gte', '$lt', '$lte'}
_RANGE = {'$gt': operator.gt, '$gte': operator.ge, '$lt': operator.lt, '$lte': operator.le}
_MISSING = object()


def _kind(v) -> str:
    """JS-style type name, so True never equals 1 and 2021 never compares with '2000'."""
    if isinstance(v, bool):
        return 'boolean'
    if isinstance(v, (int, float)):
        return 'number'
    return type(v).__name__


def _same(a, b) -> bool:
    return _kind(a) == _kind(b) and a == b


def _test(value, cond) -> bool:
    if not isinstance(cond, dict):
        return value is not _MISSING and _same(value, cond)  # shorthand for $eq
    for op, arg in cond.items():
        if op not in _OPS:
            raise Exception(f'unknown filter operator: {op}')
        if op == '$ne':
            if value is not _MISSING and _same(value, arg):
                return False
            continue
        if value is _MISSING:
            return False  # a missing field matches nothing except $ne
        if op == '$eq':
            if not _same(value, arg):
                return False
        elif op == '$in':
            if not isinstance(arg, list):
                raise Exception('$in operator needs an array')
            if not any(_same(value, a) for a in arg):
                return False
        elif _kind(value) != _kind(arg) or not _RANGE[op](value, arg):
            return False
    return True


def matches_filter(metadata: Dict[str, Any], filter: Dict[str, Any]) -> bool:  # L2
    return all(_test(metadata.get(field, _MISSING), cond) for field, cond in filter.items())


def _unit(v: List[float]) -> array:
    n = math.sqrt(sum(x * x for x in v))
    return array('f', [0.0 if n == 0 else x / n for x in v])


class VectorStore:  # L1, L2, L3
    def __init__(self, opts: dict):
        dim = opts.get('dim')
        if not isinstance(dim, int) or isinstance(dim, bool) or dim < 1:
            raise ValueError('dim must be a positive integer')
        self.dim = dim
        self._spaces: Dict[str, Dict[str, dict]] = {}

    def _check(self, v: List[float]) -> None:
        if len(v) != self.dim:
            raise ValueError(f'expected dim {self.dim}, got {len(v)}')
        if not all(isinstance(x, (int, float)) and math.isfinite(x) for x in v):
            raise ValueError('vector contains NaN or Infinity')

    def _put(self, r: dict) -> None:
        self._check(r['vector'])
        vector = list(r['vector'])  # copy: callers may mutate their arrays later
        space = self._spaces.setdefault(r.get('namespace') or DEFAULT_NS, {})
        space[r['id']] = {'id': r['id'], 'vector': vector, 'unit': _unit(vector),
                          'metadata': dict(r.get('metadata') or {})}

    def add(self, r: dict) -> None:
        if r['id'] in self._spaces.get(r.get('namespace') or DEFAULT_NS, {}):
            raise Exception(f"id already exists: {r['id']}")
        self._put(r)

    def count(self, namespace: str = DEFAULT_NS) -> int:
        return len(self._spaces.get(namespace, {}))

    def search(self, vector: List[float], k: int, opts: dict = None) -> List[dict]:
        opts = opts or {}
        self._check(vector)
        q = _unit(vector)
        flt, min_score = opts.get('filter'), opts.get('minScore')
        out = []
        for s in self._spaces.get(opts.get('namespace') or DEFAULT_NS, {}).values():
            if flt and not matches_filter(s['metadata'], flt):
                continue  # filter before scoring and top-k
            score = sum(map(operator.mul, s['unit'], q))
            if min_score is not None and score < min_score:
                continue
            out.append({'id': s['id'], 'score': score, 'metadata': dict(s['metadata'])})
        out.sort(key=lambda h: (-h['score'], h['id']))
        return out[:max(0, k)]

    def get(self, id: str, namespace: str = DEFAULT_NS) -> Optional[dict]:
        s = self._spaces.get(namespace, {}).get(id)
        if s is None:
            return None
        return {'id': s['id'], 'vector': list(s['vector']), 'metadata': dict(s['metadata']),
                'namespace': namespace}

    def upsert(self, r: dict) -> None:
        self._put(r)

    def delete(self, id: str, namespace: str = DEFAULT_NS) -> bool:
        space = self._spaces.get(namespace)
        if not space or id not in space:
            return False
        del space[id]
        if not space:
            del self._spaces[namespace]
        return True

    def namespaces(self) -> List[str]:
        return sorted(self._spaces)

    def to_json(self) -> str:
        records = [{'id': r['id'], 'vector': r['vector'], 'metadata': r['metadata'], 'namespace': ns}
                   for ns, space in self._spaces.items() for r in space.values()]
        return _json.dumps({'version': FORMAT_VERSION, 'dim': self.dim, 'records': records})

    @staticmethod
    def from_json(json: str) -> 'VectorStore':
        data = _json.loads(json)
        if data.get('version') != FORMAT_VERSION:
            raise Exception(f"unsupported version: {data.get('version')}")
        store = VectorStore({'dim': data['dim']})
        for r in data['records']:
            store.add(r)
        return store
