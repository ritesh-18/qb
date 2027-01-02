"""Python half of the language bridge (see ../client.mjs for the wire format).

    python3 harness.py <bridge.json> <solution.py>

Loads the learner's solution.py with the question's node classes (ListNode, TreeNode, ...), error classes and the
usual imports already defined, then answers call/new/method/get/invoke/next requests from the TypeScript tests.
"""
import sys, os, json, math, time, threading, traceback, re, types, asyncio, inspect, dataclasses

SPEC = json.load(open(sys.argv[1]))
USER_FILE = sys.argv[2]
CALL_TIMEOUT = int(os.environ.get('QB_CALL_TIMEOUT_MS', '10000')) / 1000.0
EXPORTS = {e['name']: e for e in SPEC['exports']}
TYPES = SPEC.get('types', {})


def _rt(t):
    n = 0
    while isinstance(t, dict) and t.get('t') == 'ref' and TYPES.get(t['name'], {}).get('kind') == 'alias' and n < 20:
        t = TYPES[t['name']]['type']
        n += 1
    return t


# ── node classes (tracked: a field write marks the node dirty) ────────────────
_DEFAULTS = {'null': None, 'undefined': None, 'true': True, 'false': False, "''": '', '""': '', '[]': list, '{}': dict}


def _default(text):
    if text is None:
        return None
    t = text.strip()
    if t in _DEFAULTS:
        return _DEFAULTS[t]
    try:
        return json.loads(t)
    except Exception:
        try:
            return float(t) if '.' in t else int(t.replace('_', ''))
        except Exception:
            return None


DIRTY = {}  # id(node) -> node, written since the last message
APPLYING = [False]


class _Tracked:
    def __setattr__(self, k, v):
        object.__setattr__(self, k, v)
        if not APPLYING[0]:
            DIRTY[id(self)] = self


def _make_node_class(e):
    fields = [f['name'] for f in e['fields']]
    params = e['ctor']['params']
    arrays = {f['name'] for f in e['fields'] if (_rt(f['type']) or {}).get('t') == 'array'}

    def __init__(self, *args, **kw):
        vals = {}
        for i, p in enumerate(params):
            if i < len(args):
                v = args[i]
            elif p['name'] in kw:
                v = kw[p['name']]
            else:
                d = _default(p.get('default'))
                v = d() if callable(d) else d
            vals[p['name']] = v
        for f in fields:
            v = vals.get(f)
            if v is None and f in arrays:
                v = []
            setattr(self, f, v)

    def __repr__(self):
        first = fields[0] if fields else None
        return f"{e['name']}({getattr(self, first, '')!r})" if first else e['name'] + '()'

    return type(e['name'], (_Tracked,), {'__init__': __init__, '__repr__': __repr__, '_qb_fields': fields})


NODE_CLASSES = {e['name']: _make_node_class(e) for e in SPEC['exports'] if e['kind'] == 'class' and e.get('role') == 'node'}
NODE_TYPES = tuple(NODE_CLASSES.values())


def _field_kind(t):
    t = _rt(t)
    if isinstance(t, dict) and t.get('t') == 'nullable':
        t = _rt(t.get('of'))
    if isinstance(t, dict) and t.get('t') == 'ref' and t['name'] in NODE_CLASSES:
        return 'ref'
    if isinstance(t, dict) and t.get('t') == 'array':
        e = _rt(t.get('of'))
        if isinstance(e, dict) and e.get('t') == 'nullable':
            e = _rt(e.get('of'))
        if isinstance(e, dict) and e.get('t') == 'ref' and e['name'] in NODE_CLASSES:
            return 'refs'
    return 'val'


NODE_META = {e['name']: [(f['name'], _field_kind(f['type'])) for f in e['fields']] for e in SPEC['exports'] if e['kind'] == 'class' and e.get('role') == 'node'}


class RangeError(ValueError):
    """Raise this (or ValueError) for invalid input; the tests see a JavaScript RangeError."""


class JsError(Exception):
    def __init__(self, kind, message, fields=None):
        super().__init__(message)
        self.kind = kind
        for k, v in (fields or {}).items():
            try:
                setattr(self, k, v)
            except Exception:
                pass


def _make_error_class(e):
    names = [p['name'] for p in e['ctor']['params']]
    mi = names.index('message') if 'message' in names else 0

    def __init__(self, *args, **kw):
        Exception.__init__(self, *([args[mi]] if len(args) > mi else []))
        object.__setattr__(self, '_qb_args', list(args))
        for n, v in zip(names, args):
            if n != 'message':
                setattr(self, n, v)
        for k, v in kw.items():
            setattr(self, k, v)

    return type(e['name'], (Exception,), {'__init__': __init__, '_qb_js_error': True})


ERROR_CLASSES = {e['name']: _make_error_class(e) for e in SPEC['exports'] if e['kind'] == 'class' and not e.get('user') and re.search(r'Error$', e.get('extends') or '')}

# ── load the learner's code ─────────────────────────────────────────────────
PRELUDE = '''
from typing import *
import collections, heapq, math, bisect, itertools, functools, re, random, string, operator, asyncio
from collections import deque, defaultdict, Counter, OrderedDict
from heapq import heappush, heappop, heapify, heappushpop, heapreplace, nlargest, nsmallest, merge
from functools import lru_cache, cache, reduce, cmp_to_key, partial
from itertools import accumulate, combinations, permutations, product, chain, groupby, islice, zip_longest
from bisect import bisect_left, bisect_right, insort
from dataclasses import dataclass, field
'''
MOD = types.ModuleType('solution')
MOD.__file__ = USER_FILE
G = MOD.__dict__
LOAD_ERROR = None
try:
    exec(compile(PRELUDE, '<prelude>', 'exec'), G)
    G.update(NODE_CLASSES)
    G.update(ERROR_CLASSES)
    G['RangeError'] = RangeError
    sys.modules['solution'] = MOD
    src = open(USER_FILE, encoding='utf-8').read()
    exec(compile(src, 'solution.py', 'exec'), G)
    for k, v in NODE_CLASSES.items():  # the tests' node classes win over a learner's own copy
        G[k] = v
except BaseException as ex:  # noqa: BLE001
    LOAD_ERROR = ex


def snake(name):
    return re.sub(r'(?<=[a-z0-9])([A-Z])', r'_\1', name).lower()


def find(name, where=None):
    where = G if where is None else where
    get = (lambda n: where.get(n)) if isinstance(where, dict) else (lambda n: getattr(where, n, None))
    for n in (name, snake(name), name[:1].lower() + name[1:]):
        v = get(n)
        if v is not None:
            return v
    return None


_FIND_CACHE = {}


def find_cached(name, where):
    k = (type(where), name)
    f = _FIND_CACHE.get(k)
    if f is None:
        for n in (name, snake(name), name[:1].lower() + name[1:]):
            if getattr(type(where), n, None) is not None:
                f = n
                break
        if f is None:
            return find(name, where)
        _FIND_CACHE[k] = f
    return getattr(where, f)


# ── registries ──────────────────────────────────────────────────────────────
nodes_by_id = {}
node_ids = {}  # id(obj) -> node id (objects are kept alive by nodes_by_id)
next_node = [-1]
handles = {}
handle_ids = {}
next_handle = [1]
snap = {}  # node id -> row last seen by both sides
js_knows = set()


def node_id(obj):
    k = id(obj)
    nid = node_ids.get(k)
    if nid is None:
        nid = next_node[0]
        next_node[0] -= 1
        node_ids[k] = nid
        nodes_by_id[nid] = obj
    return nid


def handle_for(obj):
    k = id(obj)
    h = handle_ids.get(k)
    if h is None:
        h = next_handle[0]
        next_handle[0] += 1
        handle_ids[k] = h
        handles[h] = obj
    return h


BIG = 2 ** 53
_RE_FLAGS = {'i': re.IGNORECASE, 'm': re.MULTILINE, 's': re.DOTALL}


# ── encoding ────────────────────────────────────────────────────────────────
class Encoder:
    """Encodes values; nodes are sent in columns ({cls, ids, cols}), only when new or changed."""

    def __init__(self):
        self.groups = {}
        self.visited = set()
        self.pending = []
        # every node written since the last message goes along (the tests may reach it another way)
        for k, obj in list(DIRTY.items()):
            nid = node_ids.get(k)
            if nid is not None and nid in js_knows and nid not in self.visited:
                self.visited.add(nid)
                self.pending.append((nid, obj))

    def node(self, v):
        nid = node_id(v)
        if nid in js_knows and id(v) not in DIRTY:
            return nid  # the tests already have it, unchanged
        if nid not in self.visited:
            self.visited.add(nid)
            self.pending.append((nid, v))
        return nid

    def enc(self, v):
        if v is None:
            return None
        if v is True or v is False:
            return v
        t = type(v)
        if t is int:
            return v if -BIG <= v <= BIG else {'$big': str(v)}
        if t is float:
            if math.isfinite(v):
                return v
            return {'$num': 'NaN' if math.isnan(v) else ('Infinity' if v > 0 else '-Infinity')}
        if t is str:
            return v
        if t is list or t is tuple:
            e = self.enc
            return [e(x) for x in v]
        if isinstance(v, NODE_TYPES):
            return {'$n': self.node(v)}
        if isinstance(v, dict):
            if all(type(k) is str for k in v):
                return {k: self.enc(x) for k, x in v.items()}
            return {'$map': [[self.enc(k), self.enc(x)] for k, x in v.items()]}
        if isinstance(v, (set, frozenset)):
            return {'$set': [self.enc(x) for x in v]}
        if isinstance(v, bool):
            return bool(v)
        if isinstance(v, int):
            return int(v)
        if isinstance(v, float):
            return self.enc(float(v))
        if isinstance(v, str):
            return str(v)
        if isinstance(v, (list, tuple)):
            return [self.enc(x) for x in v]
        if isinstance(v, JsFunction):
            return {'$fn': v.fid}
        if isinstance(v, re.Pattern):
            return {'$re': v.pattern, 'flags': ''.join(k for k, f in _RE_FLAGS.items() if v.flags & f)}
        if inspect.isasyncgen(v) or (hasattr(v, '__anext__') and not isinstance(v, JsAsyncIterator)):
            return {'$ait': handle_for(v)}
        if inspect.isgenerator(v) or (hasattr(v, '__next__') and hasattr(v, '__iter__') and not hasattr(v, '__len__')):
            return {'$it': handle_for(v)}
        if dataclasses.is_dataclass(v) and not isinstance(v, type):
            return {f.name: self.enc(getattr(v, f.name)) for f in dataclasses.fields(v)}
        if isinstance(v, (bytes, bytearray)):
            return list(v)
        cls = type(v).__name__
        if cls in EXPORTS and EXPORTS[cls]['kind'] == 'class' and EXPORTS[cls].get('user'):
            return {'$h': handle_for(v), 'cls': cls}
        if callable(v) and not isinstance(v, type):
            return {'$pyfn': handle_for(v), 'async': inspect.iscoroutinefunction(v)}
        if isinstance(v, BaseException):
            return {'message': str(v)}
        if getattr(type(v), '__module__', '') == 'solution' and any(not a.startswith('_') and callable(getattr(type(v), a, None)) for a in dir(type(v))):
            return {'$h': handle_for(v), 'cls': cls, 'obj': 1}  # an object with methods: the tests get a live reference
        if hasattr(v, '__iter__') and not hasattr(v, '__dict__'):
            return [self.enc(x) for x in v]
        if hasattr(v, '__dict__'):
            return {k: self.enc(x) for k, x in vars(v).items() if not k.startswith('_')}
        return str(v)

    def flush(self):
        node = self.node
        enc = self.enc
        while self.pending:
            nid, obj = self.pending.pop()
            DIRTY.pop(id(obj), None)
            cls = type(obj).__name__
            meta = NODE_META.get(cls)
            if meta is None:
                meta = [(k, 'val') for k in vars(obj)]
            row = []
            for f, kind in meta:
                x = getattr(obj, f, None)
                if kind == 'ref':
                    row.append(None if x is None else node(x))
                elif kind == 'refs':
                    row.append(None if x is None else [None if c is None else node(c) for c in x])
                else:
                    row.append(enc(x))
            if nid in js_knows and snap.get(nid) == row:
                continue
            snap[nid] = row
            js_knows.add(nid)
            g = self.groups.get(cls)
            if g is None:
                g = self.groups[cls] = {'cls': cls, 'ids': [], 'cols': {f: [] for f, _ in meta}}
            g['ids'].append(nid)
            cols = g['cols']
            for (f, _), x in zip(meta, row):
                cols[f].append(x)
        return list(self.groups.values())


class JsFunction:
    """A JavaScript function passed in by the tests; calling it asks the test side to run it."""

    def __init__(self, fid, is_async=False):
        self.fid = fid
        self.is_async = is_async

    def _call(self, *args):
        e = Encoder()
        msg = {'op': 'cb', 'fn': self.fid, 'args': [e.enc(a) for a in args]}
        msg['nodes'] = e.flush()
        send(msg)
        while True:
            r = json.loads(read_line())
            if 'op' in r:  # the callback called back into this program: answer that first
                send(serve_one(r))
                continue
            break
        apply_nodes(r.get('nodes'))
        if not r.get('ok'):
            raise make_error(r.get('error') or {})
        return dec(r.get('value'))

    def __call__(self, *args):
        if self.is_async:
            async def run():
                return self._call(*args)

            return run()
        return self._call(*args)


class JsObject:
    """A JavaScript object with methods (e.g. an ArrayReader): attribute and item access both work."""

    def __init__(self, d):
        object.__setattr__(self, '_d', d)

    def __getattr__(self, k):
        d = object.__getattribute__(self, '_d')
        if k in d:
            return d[k]
        sk = re.sub(r'_([a-z])', lambda m: m.group(1).upper(), k)
        if sk in d:
            return d[sk]
        raise AttributeError(k)

    def __getitem__(self, k):
        return object.__getattribute__(self, '_d')[k]

    def __contains__(self, k):
        return k in object.__getattribute__(self, '_d')

    def get(self, *a):
        d = object.__getattribute__(self, '_d')
        if 'get' in d and callable(d['get']):
            return d['get'](*a)
        return d.get(*a)

    def keys(self):
        return object.__getattribute__(self, '_d').keys()

    def __repr__(self):
        return f'JsObject({object.__getattribute__(self, "_d")!r})'


class JsIterator:
    """A JavaScript iterator (possibly infinite): items are pulled one at a time."""

    def __init__(self, iid):
        self.iid = iid
        self.done = False

    def __iter__(self):
        return self

    def __next__(self):
        if self.done:
            raise StopIteration
        send({'op': 'cb', 'iter': self.iid, 'args': []})
        while True:
            r = json.loads(read_line())
            if 'op' in r:
                send(serve_one(r))
                continue
            break
        apply_nodes(r.get('nodes'))
        if not r.get('ok'):
            raise make_error(r.get('error') or {})
        v = r.get('value') or {}
        if v.get('done'):
            self.done = True
            raise StopIteration
        return dec(v.get('value'))


class JsAsyncIterator:
    """A JavaScript async iterable passed in by the tests: `async for x in it`."""

    def __init__(self, iid):
        self.iid = iid
        self.done = False

    def __aiter__(self):
        return self

    async def __anext__(self):
        if self.done:
            raise StopAsyncIteration
        send({'op': 'cb', 'iter': self.iid, 'args': []})
        while True:
            r = json.loads(read_line())
            if 'op' in r:
                send(serve_one(r))
                continue
            break
        apply_nodes(r.get('nodes'))
        if not r.get('ok'):
            raise make_error(r.get('error') or {})
        v = r.get('value') or {}
        if v.get('done'):
            self.done = True
            raise StopAsyncIteration
        return dec(v.get('value'))


ARRAYS = {}


def make_error(err):
    kind = err.get('kind', 'Error')
    fields = {k: dec(v) for k, v in (err.get('fields') or {}).items()}
    C = ERROR_CLASSES.get(kind)
    if C is not None:
        ex = C(err.get('message', ''))
        for k, v in fields.items():
            setattr(ex, k, v)
        return ex
    return JsError(kind, err.get('message', 'error'), fields)


def apply_nodes(groups):
    if not groups:
        return
    APPLYING[0] = True
    try:
        for g in groups:
            C = NODE_CLASSES.get(g['cls'])
            for nid in g['ids']:
                if nid not in nodes_by_id:
                    obj = C.__new__(C) if C else types.SimpleNamespace()
                    nodes_by_id[nid] = obj
                    node_ids[id(obj)] = nid
        byid = nodes_by_id
        for g in groups:
            meta = NODE_META.get(g['cls']) or [(k, 'val') for k in g['cols']]
            cols = g['cols']
            ids = g['ids']
            rows = [[] for _ in ids]
            for f, kind in meta:
                col = cols.get(f, [None] * len(ids))
                for i, (nid, x) in enumerate(zip(ids, col)):
                    rows[i].append(x)
                    obj = byid[nid]
                    if kind == 'ref':
                        object.__setattr__(obj, f, None if x is None else byid[x])
                    elif kind == 'refs':
                        object.__setattr__(obj, f, None if x is None else [None if c is None else byid[c] for c in x])
                    else:
                        object.__setattr__(obj, f, dec(x))
            for nid, row in zip(ids, rows):
                snap[nid] = row
                js_knows.add(nid)
    finally:
        APPLYING[0] = False


def _fields_of(t):
    t = _rt(t)
    if isinstance(t, dict) and t.get('t') == 'nullable':
        t = _rt(t.get('of'))
    if not isinstance(t, dict):
        return None
    if t.get('t') == 'obj':
        return {f['name']: f['type'] for f in t.get('fields', [])}
    if t.get('t') == 'ref':
        d = TYPES.get(t['name'], {})
        if d.get('kind') in ('struct', 'interface'):
            out = {f['name']: f['type'] for f in d.get('fields', [])}
            for m in d.get('methods', []):
                out[m['name']] = {'t': 'fn', 'params': m.get('params', []), 'ret': m.get('ret')}
            return out
    return None


def _elem(t):
    t = _rt(t)
    if isinstance(t, dict) and t.get('t') == 'nullable':
        t = _rt(t.get('of'))
    if isinstance(t, dict) and t.get('t') in ('array', 'set'):
        return t.get('of')
    return None


def _returns_promise(t):
    t = _rt(t)
    if isinstance(t, dict) and t.get('t') == 'nullable':
        t = _rt(t.get('of'))
    if not (isinstance(t, dict) and t.get('t') == 'fn'):
        return False
    r = _rt(t.get('ret')) or {}
    if r.get('t') == 'promise':
        return True
    # T | Promise<T>: the JS function may return either; treat as async only if JS said so
    return False


class _RemoteMethod:
    pass


def dec(v, t=None):
    if v is None or type(v) in (int, float, str, bool):
        return v
    if type(v) is list:
        et = _elem(t)
        return [dec(x, et) for x in v]
    if '$n' in v and len(v) == 1:
        return nodes_by_id[v['$n']]
    if '$h' in v:
        return handles[v['$h']]
    if '$fn' in v:
        return JsFunction(v['$fn'], bool(v.get('async')) or _returns_promise(t))
    if '$pyfnRef' in v:
        return handles[v['$pyfnRef']]
    if '$a' in v and len(v) == 1:
        return ARRAYS[v['$a']]
    if '$aset' in v:
        a = dec(v['v'], t)
        ARRAYS[v['$aset']] = a
        return a
    if '$jsiter' in v:
        return JsIterator(v['$jsiter'])
    if '$jsaiter' in v:
        return JsAsyncIterator(v['$jsaiter'])
    if '$map' in v:
        return {_key(dec(k)): dec(x) for k, x in v['$map']}
    if '$set' in v:
        return set(_key(dec(x)) for x in v['$set'])
    if '$undef' in v:
        return None
    if '$num' in v:
        return float(v['$num'].replace('Infinity', 'inf'))
    if '$big' in v:
        return int(v['$big'])
    if '$re' in v:
        flags = 0
        for c in v.get('flags', ''):
            flags |= _RE_FLAGS.get(c, 0)
        return re.compile(v['$re'], flags)
    ft = _fields_of(t)
    rt = _rt(t)
    vt = rt.get('v') if isinstance(rt, dict) and rt.get('t') in ('record', 'map') else None
    d = {k: dec(x, (ft or {}).get(k, vt)) for k, x in v.items()}
    if any(isinstance(x, JsFunction) for x in d.values()) and not (isinstance(rt, dict) and rt.get('t') in ('record', 'map')):
        return JsObject(d)
    return d


def _key(k):
    return tuple(_key(x) for x in k) if isinstance(k, list) else k


# ── errors ──────────────────────────────────────────────────────────────────
def js_kind(ex):
    name = type(ex).__name__
    if isinstance(ex, JsError):
        return ex.kind
    if name in ERROR_CLASSES or getattr(ex, '_qb_js_error', False):
        return name
    if name in ('RangeError', 'TypeError', 'SyntaxError', 'ReferenceError'):
        return name
    if isinstance(ex, (ValueError, IndexError, ArithmeticError, OverflowError, KeyError)):
        return 'RangeError'
    return 'Error'


def user_trace(ex):
    frames = [f for f in traceback.extract_tb(ex.__traceback__) if f.filename == 'solution.py']
    return '\n'.join(f'  at {f.name} (solution.py:{f.lineno})  {f.line or ""}'.rstrip() for f in frames[-6:])


def error_message(ex):
    if isinstance(ex, RecursionError):
        return 'RecursionError: maximum recursion depth exceeded (use an iterative approach or an explicit stack)'
    msg = str(ex.args[0]) if len(getattr(ex, 'args', ())) == 1 else str(ex)
    if isinstance(ex, KeyError):
        msg = f'KeyError: {msg}'
    elif js_kind(ex) == 'Error' and isinstance(ex, (NameError, AttributeError, AssertionError, NotImplementedError, ImportError, LookupError, MemoryError, UnboundLocalError)):
        msg = f'{type(ex).__name__}: {msg}' if msg else type(ex).__name__
    elif not msg:
        msg = type(ex).__name__
    return msg


def error_payload(ex):
    err = {'kind': js_kind(ex), 'message': error_message(ex), 'trace': user_trace(ex)}
    if getattr(ex, '_qb_args', None) is not None:
        e0 = Encoder()
        err['args'] = [e0.enc(a) for a in ex._qb_args]
    fields = {k: v for k, v in vars(ex).items() if not k.startswith('_') and k != 'kind'} if hasattr(ex, '__dict__') else {}
    if fields:
        e = Encoder()
        err['fields'] = {k: e.enc(v) for k, v in fields.items()}
    return err


# ── running user code ───────────────────────────────────────────────────────
deadline = [None]
LOOP = asyncio.new_event_loop()
asyncio.set_event_loop(LOOP)


PARENT = os.getppid()


def watchdog():
    n = 0
    while True:
        time.sleep(0.05)
        n += 1
        if n % 20 == 0 and os.getppid() != PARENT:
            os._exit(0)  # the test process is gone
        d = deadline[0]
        if d is not None and time.perf_counter() > d:
            sys.stdout.flush()
            os._exit(124)


def _drive(coro):
    """Runs a coroutine that only awaits bridge callbacks (they complete at once) without an event loop."""
    try:
        while True:
            y = coro.send(None)
            if y is not None:
                raise RuntimeError('bridge: this async code awaits a real timer or task inside another async call')
    except StopIteration as st:
        return st.value


def _await(r):
    if inspect.iscoroutine(r) or isinstance(r, asyncio.Future):
        if LOOP.is_running():
            if inspect.iscoroutine(r):
                return _drive(r)
            raise RuntimeError('bridge: an async call from inside another async call is not supported')
        return LOOP.run_until_complete(r)
    return r


def run_user(fn, args):
    outer = deadline[0]
    deadline[0] = time.perf_counter() + CALL_TIMEOUT
    t0 = time.perf_counter()
    try:
        r = _await(fn(*args))
        return r, (time.perf_counter() - t0) * 1000.0
    finally:
        deadline[0] = outer


_PT = {}


def param_types(name, op, cls=None):
    k = (name, op, cls)
    r = _PT.get(k)
    if r is None:
        e = EXPORTS.get(cls or name) or {}
        if op == 'call':
            r = [p['type'] for p in e.get('params', [])]
        elif op == 'new':
            r = [p['type'] for p in (e.get('ctor') or {}).get('params', [])]
        else:
            r = []
            for m in e.get('methods', []):
                if m['name'] == name:
                    r = [p['type'] for p in m.get('params', [])]
        _PT[k] = r
    return r


_MISSING = object()


def _js_like(fn):
    """JavaScript may pass extra arguments (e.g. map's index); drop the ones a Python function can't take."""
    try:
        sig = inspect.signature(fn)
    except (TypeError, ValueError):
        return fn
    ps = list(sig.parameters.values())
    if any(p.kind in (p.VAR_POSITIONAL,) for p in ps):
        return fn
    n = len([p for p in ps if p.kind in (p.POSITIONAL_ONLY, p.POSITIONAL_OR_KEYWORD)])
    return lambda *a: fn(*a[:n])


def _samples(a):
    n = len(a)
    out = [n]
    for k in range(24):
        x = a[int((k + 0.5) * n / 24)]
        out.append((len(x), x[0] if x else None, x[-1] if x else None) if type(x) is list else x)
    return out


_MUT = {}


def mutates_of(req):
    op = req.get('op')
    if op == 'call':
        e = EXPORTS.get(req.get('name')) or {}
        return e.get('mutates', True) is not False
    if op in ('method', 'static'):
        k = (op, req.get('h'), req.get('cls'), req.get('name'))
        cls = req.get('cls') or type(handles.get(req.get('h'))).__name__
        for m in (EXPORTS.get(cls) or {}).get('methods', []):
            if m['name'] == req.get('name'):
                return m.get('mutates', True) is not False
        return True
    return True


def handle(req):
    op = req.get('op')
    apply_nodes(req.get('nodes'))
    if op == 'noop':
        return {'ok': True, 'value': None, 'ms': 0}
    if op == 'free':
        for nid in req.get('ids') or []:
            obj = nodes_by_id.pop(nid, None)
            if obj is not None:
                node_ids.pop(id(obj), None)
                DIRTY.pop(id(obj), None)
            snap.pop(nid, None)
            js_knows.discard(nid)
        return {'ok': True, 'value': None, 'ms': 0}
    if LOAD_ERROR is not None:
        ex = LOAD_ERROR
        msg = f'Your solution.py failed to load: {type(ex).__name__}: {ex}'
        if isinstance(ex, SyntaxError):
            msg = f'SyntaxError in solution.py line {ex.lineno}: {ex.msg}\n    {(ex.text or "").rstrip()}'
        return {'ok': False, 'error': {'kind': 'Error', 'message': msg}, 'ms': 0}
    raw = req.get('args') or []
    try:
        if op == 'call':
            fn = find(req['name'])
            if fn is None:
                raise JsError('Error', f"solution.py has no function {req['name']} (or {snake(req['name'])})")
            pts = param_types(req['name'], 'call')
        elif op == 'new':
            fn = find(req['cls'])
            if fn is None:
                raise JsError('Error', f"solution.py has no class {req['cls']}")
            pts = param_types(None, 'new', req['cls'])
        elif op == 'method':
            obj = handles[req['h']]
            fn = find_cached(req['name'], obj)
            if fn is None:
                raise JsError('Error', f"{type(obj).__name__} has no method {req['name']} (or {snake(req['name'])})")
            pts = param_types(req['name'], 'method', type(obj).__name__)
        elif op == 'static':
            C = find(req['cls'])
            fn = find(req['name'], C)
            if fn is None:
                raise JsError('Error', f"{req['cls']} has no static method {req['name']}")
            pts = param_types(req['name'], 'method', req['cls'])
        elif op == 'invoke':
            fn = _js_like(handles[req['h']])
            pts = []
        elif op == 'get':
            obj = handles[req['h']]
            name = req['name']
            v = _MISSING
            for n in (name, snake(name)):
                if hasattr(obj, n):
                    v = getattr(obj, n)
                    break
            e = Encoder()
            if v is _MISSING:
                out = {'$undef': 1}
            elif inspect.ismethod(v) or inspect.isbuiltin(v):
                out = {'$method': 1, 'async': inspect.iscoroutinefunction(v)}
            else:
                out = e.enc(v)
            return {'ok': True, 'value': out, 'nodes': e.flush(), 'ms': 0}
        elif op == 'anext':
            it = handles[req['h']]
            t0 = time.perf_counter()
            try:
                out = {'done': False, 'value': _await(it.__anext__())}
            except StopAsyncIteration:
                out = {'done': True, 'value': None}
            e = Encoder()
            return {'ok': True, 'value': {'done': out['done'], 'value': e.enc(out['value'])}, 'nodes': e.flush(), 'ms': (time.perf_counter() - t0) * 1000}
        elif op == 'next':
            it = handles[req['h']]
            t0 = time.perf_counter()
            try:
                out = {'done': False, 'value': next(it)}
            except StopIteration:
                out = {'done': True, 'value': None}
            e = Encoder()
            return {'ok': True, 'value': {'done': out['done'], 'value': e.enc(out['value'])}, 'nodes': e.flush(), 'ms': (time.perf_counter() - t0) * 1000}
        else:
            raise JsError('Error', f'bridge: unknown op {op}')
        plain = all(a is None or type(a) in (int, float, str, bool) for a in raw)
        args = raw if plain else [dec(a, pts[i] if i < len(pts) else None) for i, a in enumerate(raw)]
        mut = mutates_of(req)
        before = None if mut else [_samples(a) if type(a) is list and len(a) >= 256 else None for a in args]
        value, ms = run_user(fn, args)
        if plain and op != 'new' and not DIRTY and (value is None or type(value) in (str, bool) or (type(value) is int and -BIG <= value <= BIG) or (type(value) is float and math.isfinite(value))):
            return {'ok': True, 'value': value, 'ms': ms}
        e = Encoder()
        out = {'$h': handle_for(value), 'cls': req['cls']} if op == 'new' else e.enc(value)
        # copy array arguments back only when this call may change them (or it visibly did)
        if mut:
            sync = [e.enc(a) if type(a) is list else None for a in args]
        else:
            sync = [e.enc(a) if b is not None and _samples(a) != b else None for a, b in zip(args, before)]
        return {'ok': True, 'value': out, 'sync': sync if any(s is not None for s in sync) else None, 'nodes': e.flush(), 'ms': ms}
    except BaseException as ex:  # noqa: BLE001
        if isinstance(ex, (SystemExit, KeyboardInterrupt)):
            raise
        e = Encoder()
        return {'ok': False, 'error': error_payload(ex), 'nodes': e.flush(), 'ms': 0}


# ── the serve loop ──────────────────────────────────────────────────────────
OUT = None
IN = None
STATE = {'deferred_ms': 0.0, 'deferred_err': None}


def send(msg):
    if msg is None:
        return
    OUT.write((json.dumps(msg, separators=(',', ':'), allow_nan=False) + '\n').encode())
    OUT.flush()


def read_line():
    line = IN.readline()
    if not line:
        os._exit(0)
    return line


def serve_one(req):
    """Handles one request; returns the reply, or None for a no-reply (deferred) call."""
    try:
        resp = handle(req)
    except BaseException as ex:  # noqa: BLE001
        resp = {'ok': False, 'error': {'kind': 'Error', 'message': f'bridge error: {type(ex).__name__}: {ex}'}, 'ms': 0}
    sys.stdout.flush()
    if req.get('noreply'):
        STATE['deferred_ms'] += resp.get('ms') or 0
        if not resp.get('ok') and STATE['deferred_err'] is None:
            STATE['deferred_err'] = dict(resp.get('error') or {}, name=req.get('name', '?'))
        return None
    if STATE['deferred_ms']:
        resp['ms'] = (resp.get('ms') or 0) + STATE['deferred_ms']
        STATE['deferred_ms'] = 0.0
    if STATE['deferred_err'] is not None:
        resp = {'ok': False, 'deferredError': STATE['deferred_err'], 'ms': resp.get('ms', 0)}
        STATE['deferred_err'] = None
    return resp


def serve():
    global IN, OUT
    IN = open(os.environ['QB_REQ'], 'rb')
    OUT = open(os.environ['QB_RES'], 'wb')
    asyncio.set_event_loop(LOOP)  # this thread runs the learner's async code
    threading.Thread(target=watchdog, daemon=True).start()
    send({'ready': 1})
    while True:
        line = IN.readline()
        if not line:
            break
        try:
            req = json.loads(line)
        except ValueError as ex:
            send({'ok': False, 'error': {'kind': 'Error', 'message': f'bridge: bad request: {ex}'}, 'ms': 0})
            continue
        try:
            send(serve_one(req))
        except ValueError as ex:
            send({'ok': False, 'error': {'kind': 'Error', 'message': f'could not send the result back: {ex}'}, 'ms': 0})


if __name__ == '__main__':
    sys.setrecursionlimit(1_000_000)
    threading.stack_size(512 * 1024 * 1024)
    t = threading.Thread(target=serve)
    t.start()
    t.join()
    sys.stdout.flush()
    os._exit(0)
