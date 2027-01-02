// Test-side half of the language bridge. The generated src/index.ts (see proxy.mjs) imports this and forwards
// every user export to a native process (Python / Java / C++) over two FIFOs, one JSON message per line.
// The existing TypeScript tests run unchanged.
//
// Wire format (both directions): one JSON object per line.
//   -> {op:'call', name, args, nodes}             call a user function
//   -> {op:'new', cls, args, nodes}                construct a user class instance    <- value {$h:id, cls}
//   -> {op:'method', h, name, args, nodes}         call a method on a handle
//   -> {op:'static', cls, name, args, nodes}       call a static method
//   -> {op:'get', h, name}                         read a getter / public field
//   -> {op:'next', h}                              pull from a native iterator      <- value {done, value}
//   <- {ok:true, value, nodes, sync, ms}          result; `sync` = post-call values of array args (in-place edits)
//   <- {ok:false, error:{kind, message, trace}, nodes, ms}
//   <- {op:'cb', fn, args, nodes}                  native calls back a JS function; reply {ok, value|error, nodes}
//   <- {crash: exitCode, stderr}                   written by the wrapper when the process dies
// Values: JSON, plus {$n:id} node refs (fields in the message's `nodes` table), {$h:id,cls} native objects,
// {$fn:id} JS callbacks, {$map:[[k,v]]}, {$set:[]}, {$undef:1}, {$num:'NaN'|'Infinity'|'-Infinity'}, {$big:'123'},
// {$it:id} native iterator.
import { spawn, execFileSync } from 'node:child_process';
import { openSync, readSync, writeSync, mkdtempSync, closeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ERRORS = { RangeError, TypeError, SyntaxError, ReferenceError, EvalError, URIError, Error };

export function createBridge(cfg) {
  // cfg: { cmd: string[], cwd, lang, label, factor, callTimeoutMs, spec: {exports, types} }
  const spec = cfg.spec;
  const byName = new Map(spec.exports.map((e) => [e.name, e]));
  const mayThrow = new Set(spec.throws ?? []);
  const nodeClasses = new Map(); // name -> class
  const nodeFieldsOf = new Map(); // name -> field names
  for (const e of spec.exports) if (e.kind === 'class' && e.role === 'node') nodeFieldsOf.set(e.name, e.fields.map((f) => f.name));
  const userClasses = new Map(); // name -> JS stand-in class (registered by the proxy)
  const errorClasses = new Map(); // given error classes (class FooError extends Error)

  // ── process + FIFOs ──────────────────────────────────────────────────────
  let proc = null;
  let reqFd = -1;
  let resFd = -1;
  let buf = Buffer.alloc(0);
  let dead = null; // message of the last crash
  let generation = 0;
  let stderrTail = '';

  function start() {
    const dir = mkdtempSync(join(tmpdir(), 'qbb-'));
    const req = join(dir, 'req');
    const res = join(dir, 'res');
    execFileSync('mkfifo', [req, res]);
    // The wrapper reports a crash on the response FIFO, so a blocked read always wakes up.
    const wrapped = ['sh', '-c', '"$@"; code=$?; printf \'{"crash":%s}\\n\' "$code" > "$QB_RES"', 'qb', ...cfg.cmd];
    proc = spawn(wrapped[0], wrapped.slice(1), {
      cwd: cfg.cwd,
      env: { ...process.env, QB_REQ: req, QB_RES: res, QB_CALL_TIMEOUT_MS: String(cfg.callTimeoutMs ?? 10000) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    proc.stdout.on('data', (d) => console.log(d.toString('utf8').replace(/\n$/, '')));
    proc.stderr.on('data', (d) => {
      const s = d.toString('utf8');
      stderrTail = (stderrTail + s).slice(-4000);
      console.error(s.replace(/\n$/, ''));
    });
    // O_RDWR opens never block. The child writes one 'ready' line once it is listening; if it dies first,
    // the wrapper writes a crash line instead, so this never hangs.
    reqFd = openSync(req, 'r+');
    resFd = openSync(res, 'r+');
    buf = Buffer.alloc(0);
    dead = null;
    const hello = readLine();
    let h;
    try {
      h = JSON.parse(hello);
    } catch {
      h = null;
    }
    if (!h || h.crash !== undefined) {
      proc = null;
      const code = h?.crash;
      const tail = stderrTail.trim().split('\n').slice(-8).join('\n');
      stderrTail = '';
      throw new Error(`Your program could not start${code !== undefined ? ` (exit code ${code})` : ''}${tail ? `:\n${tail}` : ''}`);
    }
    generation++;
    handles.clear();
    nativeKnows.clear();
    snap.clear();
    dirty.clear();
  }

  process.on('exit', () => {
    try {
      if (reqFd >= 0) closeSync(reqFd);
      proc?.kill('SIGKILL');
    } catch {}
  });

  function send(msg) {
    const data = Buffer.from(JSON.stringify(msg) + '\n');
    let off = 0;
    while (off < data.length) off += writeSync(reqFd, data, off, data.length - off);
  }

  const chunk = Buffer.allocUnsafe(1 << 20); // reused for every read
  function readLine() {
    for (;;) {
      const nl = buf.indexOf(10);
      if (nl >= 0) {
        const line = buf.toString('utf8', 0, nl);
        buf = buf.subarray(nl + 1);
        return line;
      }
      const n = readSync(resFd, chunk, 0, chunk.length, null);
      if (n === 0) throw new Error('bridge: response channel closed');
      buf = buf.length ? Buffer.concat([buf, chunk.subarray(0, n)]) : Buffer.from(chunk.subarray(0, n));
    }
  }

  // ── timing: the time spent moving data between the test and your program is not counted ──
  const realNow = performance.now.bind(performance);
  let discount = 0;
  performance.now = () => realNow() - discount;
  // Time that counts: the native program's own time (scaled per language). Everything else spent inside a bridge
  // call (encoding, the round trip, decoding, bookkeeping) is removed from performance.now().
  let counted = 0;
  let depth = 0;
  function timed(fn) {
    return function (...a) {
      if (depth++ > 0) {
        try {
          return fn.apply(this, a);
        } finally {
          depth--;
        }
      }
      const t = realNow();
      const c0 = counted;
      let r;
      try {
        r = fn.apply(this, a);
      } finally {
        depth--;
        if (!(r instanceof Promise)) discount += Math.max(0, realNow() - t - (counted - c0));
      }
      if (r instanceof Promise) {
        return r.finally(() => {
          discount += Math.max(0, realNow() - t - (counted - c0));
        });
      }
      return r;
    };
  }


  // ── values ────────────────────────────────────────────────────────────────
  const ids = new WeakMap(); // JS node -> id
  // id -> JS node, held weakly: trees a test has dropped can be freed (big suites build many large trees).
  // Dead entries are swept now and then instead of using a FinalizationRegistry (lighter per node).
  const nodeRefs = new Map();
  let sweepAt = 150_000;
  function sweep() {
    globalThis.gc?.(); // the runner starts vitest with --expose-gc for bridged languages
    const dead = [];
    for (const [id, r] of nodeRefs) {
      if (r.deref() === undefined) {
        nodeRefs.delete(id);
        snap.delete(id);
        if (nativeKnows.delete(id)) dead.push(id);
      }
    }
    sweepAt = Math.max(150_000, Math.floor(nodeRefs.size * 1.5));
    // the native program can drop those too (otherwise it keeps every node it ever saw)
    if (dead.length && proc) send({ op: 'free', ids: dead, noreply: true });
  }
  const nodesById = {
    get: (id) => nodeRefs.get(id)?.deref(),
    has: (id) => nodeRefs.get(id)?.deref() !== undefined,
    set: (id, obj) => {
      nodeRefs.set(id, new WeakRef(obj));
      if (nodeRefs.size > sweepAt) sweep();
    },
    clear: () => nodeRefs.clear(),
  };
  let nextId = 1;
  const handles = new Map(); // native handle id -> JS stand-in
  const callbacks = new Map();
  const iters = new Map();
  let nextFn = 1;

  function nodeClassOf(v) {
    const C = v.constructor;
    if (C && nodeClassNames.has(C)) return nodeClassNames.get(C);
    for (const [name, K] of nodeClasses) if (v instanceof K) return name;
    return null;
  }
  const nodeClassNames = new Map(); // class -> name (filled by api.nodes)

  // Node fields: 'ref' (one node or null), 'refs' (array of nodes), 'val' (any other value).
  const nodeMeta = new Map();
  function fieldKind(t) {
    t = resolve(t);
    if (t?.t === 'nullable') t = resolve(t.of);
    if (t?.t === 'ref' && nodeFieldsOf.has(t.name)) return 'ref';
    if (t?.t === 'array') {
      let e = resolve(t.of);
      if (e?.t === 'nullable') e = resolve(e.of);
      if (e?.t === 'ref' && nodeFieldsOf.has(e.name)) return 'refs';
    }
    return 'val';
  }
  for (const e of spec.exports) if (e.kind === 'class' && e.role === 'node') nodeMeta.set(e.name, e.fields.map((f) => [f.name, fieldKind(f.type)]));
  const snap = new Map(); // node id -> encoded row last seen by both sides
  const nativeKnows = new Set();
  // Node classes get prototype accessors (values live in `$field` own properties) so a write to a node the
  // native side already has marks it dirty: a call then sends only what changed, and never re-walks a large,
  // unchanged tree. Reads stay fast (V8 inlines prototype accessors).
  const dirty = new Set();
  function trackNodeClass(C, fields) {
    for (const f of fields) {
      const key = '$' + f;
      Object.defineProperty(C.prototype, f, {
        configurable: true,
        enumerable: false,
        get() {
          return this[key];
        },
        set(v) {
          this[key] = v;
          const id = ids.get(this);
          if (id !== undefined && nativeKnows.has(id)) dirty.add(this);
        },
      });
    }
  }
  const rawSet = (obj, f, v, tracked) => {
    if (tracked) obj['$' + f] = v;
    else obj[f] = v;
  };
  const trackedClasses = new Set();

  function sameRow(a, b) {
    if (!a || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      const y = b[i];
      if (x === y) continue;
      if (Array.isArray(x) && Array.isArray(y) && x.length === y.length && x.every((v, j) => v === y[j])) continue;
      if (x && y && typeof x === 'object' && typeof y === 'object' && JSON.stringify(x) === JSON.stringify(y)) continue;
      return false;
    }
    return true;
  }

  // Large array arguments are sent once and then referred to by id (the recorder showed the tests don't change
  // them between calls); a few sampled elements guard against an unexpected edit.
  const arrCache = new WeakMap();
  let nextArr = 1;
  const SAMPLES = 24;
  function samplesOf(a) {
    const out = [];
    const n = a.length;
    for (let k = 0; k < SAMPLES; k++) {
      const i = Math.floor(((k + 0.5) * n) / SAMPLES);
      const x = a[i];
      out.push(Array.isArray(x) ? x.length + ':' + x[0] + ':' + x[x.length - 1] : x);
    }
    return out;
  }
  function sameSamples(a, e) {
    if (a.length !== e.len) return false;
    const s2 = samplesOf(a);
    for (let k = 0; k < SAMPLES; k++) if (s2[k] !== e.samples[k]) return false;
    return true;
  }
  function cacheableArray(a) {
    if (!Array.isArray(a) || a.length < 256) return false;
    return true;
  }
  function rememberArray(a, id) {
    arrCache.set(a, { id, gen: generation, len: a.length, samples: samplesOf(a) });
  }

  /**
   * Encodes values. Node objects are traversed iteratively (long lists / deep trees are fine) and sent in
   * a compact column format: [{cls, ids:[...], cols:{field:[...]}}]; a node the native side already has,
   * unchanged, is not sent again.
   */
  function encoder() {
    const groups = new Map();
    const visited = new Set();
    const pending = [];
    const nodeId = (v) => {
      let id = ids.get(v);
      if (id === undefined) {
        id = nextId++;
        ids.set(v, id);
        nodesById.set(id, v);
      }
      // known to the native side and not written since: no need to look inside
      if (nativeKnows.has(id) && !dirty.has(v)) return id;
      if (!visited.has(id)) {
        visited.add(id);
        pending.push(v);
      }
      return id;
    };
    // every node written since the last call goes along (it may be reachable natively by another path)
    for (const v of dirty) {
      const id = ids.get(v);
      if (id !== undefined && nativeKnows.has(id) && !visited.has(id)) {
        visited.add(id);
        pending.push(v);
      }
    }
    const enc = (v) => {
      if (v === null) return null;
      if (v === undefined) return { $undef: 1 };
      const t = typeof v;
      if (t === 'number') return Number.isFinite(v) ? v : { $num: String(v) };
      if (t === 'string' || t === 'boolean') return v;
      if (t === 'bigint') return { $big: v.toString() };
      if (t === 'function') {
        if (v.__qbpy !== undefined) return { $pyfnRef: v.__qbpy };
        const id = nextFn++;
        callbacks.set(id, v);
        return /^Async/.test(v.constructor?.name ?? '') || v.__qbAsync ? { $fn: id, async: true } : { $fn: id };
      }
      if (Array.isArray(v)) return v.map(enc);
      if (ArrayBuffer.isView(v)) return Array.from(v, enc);
      if (v instanceof RegExp) return { $re: v.source, flags: v.flags };
      if (v.__qbh !== undefined) {
        if (v.__qbgen !== generation) throw new Error(`This ${v.constructor.name} object was lost when your program crashed earlier.`);
        return { $h: v.__qbh, cls: v.constructor.name };
      }
      if (nodeClassOf(v)) return { $n: nodeId(v) };
      if (v instanceof Map) return { $map: [...v].map(([k, x]) => [enc(k), enc(x)]) };
      if (v instanceof Set) return { $set: [...v].map(enc) };
      if (cfg.lang === 'python' && typeof v[Symbol.asyncIterator] === 'function') {
        const id = nextFn++;
        iters.set(id, v[Symbol.asyncIterator]());
        return { $jsaiter: id };
      }
      if (cfg.lang === 'python' && typeof v[Symbol.iterator] === 'function' && typeof v.next === 'function') {
        // a (possibly infinite) iterator: Python pulls items one at a time
        const id = nextFn++;
        iters.set(id, v);
        return { $jsiter: id };
      }
      if (typeof v[Symbol.iterator] === 'function') {
        const arr = [];
        for (const x of v) {
          arr.push(enc(x));
          if (arr.length > 5_000_000) throw new Error('bridge: iterable too long');
        }
        return arr;
      }
      if (v instanceof Date) return v.toISOString();
      const o = {};
      for (const k of Object.keys(v)) o[k] = enc(v[k]);
      // a class instance (e.g. an ArrayReader): its methods go along as callbacks bound to it
      const proto = Object.getPrototypeOf(v);
      if (proto && proto !== Object.prototype) {
        for (let p = proto; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) {
          for (const k of Object.getOwnPropertyNames(p)) {
            if (k === 'constructor' || k in o) continue;
            const d = Object.getOwnPropertyDescriptor(p, k);
            if (typeof d?.value === 'function') {
              const b = d.value.bind(v);
              if (/^Async/.test(d.value.constructor?.name ?? '')) Object.defineProperty(b, '__qbAsync', { value: true });
              o[k] = enc(b);
            }
          }
        }
      }
      return o;
    };
    const ref = (x) => (x === null || x === undefined ? null : nodeClassOf(x) ? nodeId(x) : null);
    const flush = () => {
      while (pending.length) {
        const v = pending.pop();
        const id = ids.get(v);
        const cls = nodeClassOf(v);
        const meta = nodeMeta.get(cls) ?? Object.keys(v).map((k) => [k, 'val']);
        const row = meta.map(([f, kind]) => (kind === 'ref' ? ref(v[f]) : kind === 'refs' ? (Array.isArray(v[f]) ? v[f].map(ref) : null) : enc(v[f])));
        dirty.delete(v);
        if (nativeKnows.has(id) && sameRow(snap.get(id), row)) continue;
        snap.set(id, row);
        nativeKnows.add(id);
        let g = groups.get(cls);
        if (!g) groups.set(cls, (g = { cls, ids: [], cols: Object.fromEntries(meta.map(([f]) => [f, []])) }));
        g.ids.push(id);
        meta.forEach(([f], i) => g.cols[f].push(row[i]));
      }
      return [...groups.values()];
    };
    return { enc, flush };
  }

  function applyNodes(groups) {
    if (!groups?.length) return;
    for (const g of groups) {
      const C = nodeClasses.get(g.cls);
      for (const id of g.ids) {
        if (!nodesById.has(id)) {
          const obj = C ? Object.create(C.prototype) : {};
          ids.set(obj, id);
          nodesById.set(id, obj);
        }
      }
    }
    const node = (x) => (x === null || x === undefined ? null : nodesById.get(x));
    for (const g of groups) {
      const meta = nodeMeta.get(g.cls) ?? Object.keys(g.cols).map((k) => [k, 'val']);
      const n = g.ids.length;
      for (let i = 0; i < n; i++) {
        const id = g.ids[i];
        const obj = nodesById.get(id);
        const tracked = trackedClasses.has(g.cls);
        const row = [];
        for (const [f, kind] of meta) {
          const x = g.cols[f]?.[i];
          row.push(x);
          rawSet(obj, f, kind === 'ref' ? node(x) : kind === 'refs' ? (Array.isArray(x) ? x.map(node) : x) : dec(x), tracked);
        }
        dirty.delete(obj);
        snap.set(id, row);
        nativeKnows.add(id);
      }
    }
  }

  function dec(v) {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(dec);
    if ('$n' in v) {
      const n = nodesById.get(v.$n);
      if (!n) throw new Error(`bridge: unknown node ${v.$n} (the tests dropped it earlier)`);
      return n;
    }
    if ('$h' in v) return v.obj ? remoteObject(v.$h) : standIn(v.$h, v.cls);
    if ('$pyfn' in v) return pyFunction(v.$pyfn, v.async);
    if ('$re' in v) return new RegExp(v.$re, v.flags ?? '');
    if ('$it' in v) return iteratorFor(v.$it);
    if ('$ait' in v) return asyncIteratorFor(v.$ait);
    if ('$map' in v) return new Map(v.$map.map(([k, x]) => [dec(k), dec(x)]));
    if ('$set' in v) return new Set(v.$set.map(dec));
    if ('$undef' in v) return undefined;
    if ('$num' in v) return Number(v.$num);
    if ('$big' in v) return BigInt(v.$big);
    if ('$fn' in v) return callbacks.get(v.$fn);
    const o = {};
    for (const [k, x] of Object.entries(v)) o[k] = dec(x);
    return o;
  }

  function standIn(h, cls) {
    let s = handles.get(h);
    if (s) return s;
    const C = userClasses.get(cls);
    s = Object.create(C ? C.prototype : Object.prototype);
    Object.defineProperty(s, '__qbh', { value: h });
    Object.defineProperty(s, '__qbgen', { value: generation });
    handles.set(h, s);
    return s;
  }

  /** A function written in the native program, called from the tests. */
  const pyFns = new Map();
  function pyFunction(h, isAsync) {
    let f = pyFns.get(h);
    if (f) return f;
    f = timed(isAsync ? (...args) => roundTripAsync({ op: 'invoke', h }, args) : (...args) => roundTrip({ op: 'invoke', h }, args));
    Object.defineProperty(f, '__qbpy', { value: h });
    pyFns.set(h, f);
    return f;
  }

  /** An object with methods made by the native program (not one of the question's classes). */
  const remoteObjs = new Map();
  const SKIP = new Set(['then', 'toJSON', 'constructor', 'asymmetricMatch', '$$typeof', 'nodeType', 'tagName', '@@__IMMUTABLE_ITERABLE__@@', '@@__IMMUTABLE_RECORD__@@', '_isMockFunction']);
  function remoteObject(h) {
    let o = remoteObjs.get(h);
    if (o) return o;
    const target = {};
    Object.defineProperty(target, '__qbh', { value: h });
    Object.defineProperty(target, '__qbgen', { value: generation });
    const methods = new Map();
    o = new Proxy(target, {
      get(t, k) {
        if (typeof k === 'symbol' || SKIP.has(k) || k === '__qbh' || k === '__qbgen') return t[k];
        if (methods.has(k)) return methods.get(k);
        const v = roundTrip({ op: 'get', h, name: k }, []);
        if (v && typeof v === 'object' && v.$method) {
          const f = timed(v.async ? (...args) => roundTripAsync({ op: 'method', h, name: k }, args) : (...args) => roundTrip({ op: 'method', h, name: k }, args));
          methods.set(k, f);
          return f;
        }
        return v;
      },
    });
    remoteObjs.set(h, o);
    handles.set(h, o);
    return o;
  }

  function asyncIteratorFor(h) {
    const it = {
      next: timed(async () => {
        const r = await roundTripAsync({ op: 'anext', h }, []);
        return r && typeof r === 'object' && 'done' in r ? r : { done: true, value: undefined };
      }),
      return: async (value) => ({ done: true, value }),
      [Symbol.asyncIterator]() {
        return this;
      },
    };
    return it;
  }

  function iteratorFor(h) {
    const it = {
      next: timed(() => {
        const r = roundTrip({ op: 'next', h }, []);
        return r && typeof r === 'object' && 'done' in r ? r : { done: true, value: undefined };
      }),
      return: (value) => ({ done: true, value }),
      [Symbol.iterator]() {
        return this;
      },
    };
    return it;
  }

  // ── type-directed fix-ups of returned values (e.g. Python None where TS expects undefined) ──
  function resolve(t) {
    let guard = 0;
    while (t?.t === 'ref' && spec.types[t.name]?.kind === 'alias' && guard++ < 20) t = spec.types[t.name].type;
    return t;
  }
  function coerce(v, t) {
    t = resolve(t);
    if (!t) return v;
    switch (t.t) {
      case 'void':
      case 'undefined':
        return v === null ? undefined : v;
      case 'nullable':
        if (v === null || v === undefined) return t.undef ? undefined : null;
        return coerce(v, t.of);
      case 'int':
      case 'long':
      case 'double':
        return typeof v === 'boolean' || typeof v === 'bigint' ? Number(v) : v;
      case 'bigint':
        return typeof v === 'number' && Number.isInteger(v) ? BigInt(v) : v;
      case 'bool':
        return typeof v === 'number' ? v !== 0 : v;
      case 'array':
      case 'tuple': {
        let a = v;
        if (a instanceof Set) a = [...a];
        if (!Array.isArray(a)) return v;
        return t.t === 'array' ? a.map((x) => coerce(x, t.of)) : a.map((x, i) => coerce(x, t.items[i] ?? t.items.at(-1)));
      }
      case 'set':
        if (Array.isArray(v)) return new Set(v.map((x) => coerce(x, t.of)));
        return v;
      case 'map': {
        let m = v;
        if (m && !(m instanceof Map) && typeof m === 'object') m = new Map(Object.entries(m).map(([k, x]) => [isNum(t.k) ? Number(k) : k, x]));
        if (!(m instanceof Map)) return v;
        return new Map([...m].map(([k, x]) => [coerce(k, t.k), coerce(x, t.v)]));
      }
      case 'record': {
        let o = v;
        if (o instanceof Map) o = Object.fromEntries(o);
        if (!o || typeof o !== 'object') return v;
        const r = {};
        for (const [k, x] of Object.entries(o)) r[k] = coerce(x, t.v);
        return r;
      }
      case 'obj':
        return coerceFields(v, t.fields);
      case 'ref': {
        const d = spec.types[t.name];
        if (d?.kind === 'struct') return coerceFields(v, d.fields);
        return v;
      }
      case 'promise':
        return coerce(v, t.of);
      default:
        return v;
    }
  }
  const isNum = (t) => ['int', 'long', 'double'].includes(resolve(t)?.t);
  function coerceFields(v, fields) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
    const o = { ...v };
    for (const f of fields) {
      if (f.name in o) o[f.name] = coerce(o[f.name], f.type);
      if (f.optional && o[f.name] === null) delete o[f.name];
    }
    return o;
  }

  function syncInto(target, value) {
    if (!Array.isArray(target) || !Array.isArray(value)) return;
    if (Object.isFrozen(target)) return;
    for (let i = 0; i < value.length; i++) {
      if (Array.isArray(target[i]) && Array.isArray(value[i])) syncInto(target[i], value[i]);
      else if (target[i] !== value[i]) target[i] = value[i];
    }
    if (target.length !== value.length) target.length = value.length;
  }

  const isPlain = (v) => v === null || (typeof v === 'number' && Number.isFinite(v)) || typeof v === 'string' || typeof v === 'boolean';

  // Void calls with plain arguments that no test expects to throw are sent without waiting for a reply
  // (e.g. 100k trie.insert calls); an error in one is reported on the next call that waits.
  let deferred = 0;
  function sendDeferred(msg) {
    if (!proc) start();
    const t0 = realNow();
    msg.noreply = true;
    send(msg);
    deferred++;
  }
  const canDefer = (ret, name, args) => {
    const r = resolve(ret);
    return (r?.t === 'void' || r?.t === 'undefined') && !mayThrow.has(name) && callbacks.size === 0 && args.every(isPlain);
  };

  // ── calls ─────────────────────────────────────────────────────────────────
  function encodeArgs(msg, args, cache) {
    if (args.every(isPlain)) {
      msg.args = args;
      return;
    }
    const { enc, flush } = encoder();
    msg.args = args.map((a) => {
      if (cache && cacheableArray(a)) {
        // first use: send as usual (most arrays are used once); second use: register it; later: by id
        const e = arrCache.get(a);
        if (e && e.id && e.gen === generation && sameSamples(a, e)) return { $a: e.id };
        if (!e) {
          arrCache.set(a, { id: 0, gen: generation, len: a.length, samples: [] });
          return enc(a);
        }
        const id = e.id || nextArr++;
        const v = { $aset: id, v: enc(a) };
        rememberArray(a, id);
        return v;
      }
      return enc(a);
    });
    const nodes = flush();
    if (nodes.length) msg.nodes = nodes;
  }

  let timeouts = 0;
  let timeoutMsg = '';
  function roundTrip(msg, args, cache = false) {
    if (timeouts >= 2) throw new Error(timeoutMsg); // stop re-running a program that keeps hanging
    if (!proc) start();
    const t0 = realNow();
    encodeArgs(msg, args, cache);
    send(msg);
    let nativeMs = 0;
    for (;;) {
      const line = readLine();
      let r;
      try {
        r = JSON.parse(line);
      } catch {
        throw new Error(`bridge: bad message from your program: ${line.slice(0, 200)}`);
      }
      if (r.crash !== undefined) {
        const code = r.crash;
        proc = null;
        if (code === 124) {
          timeouts++;
          timeoutMsg = `Time limit exceeded: one call took longer than ${(cfg.callTimeoutMs ?? 10000) / 1000} s (infinite loop?). The remaining tests are skipped.`;
        }
        const why =
          code === 124
            ? `Time limit exceeded: one call took longer than ${(cfg.callTimeoutMs ?? 10000) / 1000} s (infinite loop?)`
            : code === 137 || code === 134 || code === 139
              ? `Your program crashed (${code === 139 ? 'segmentation fault' : code === 134 ? 'aborted' : 'killed, probably out of memory'})`
              : `Your program exited with code ${code}`;
        const tail = stderrTail.trim().split('\n').slice(-6).join('\n');
        stderrTail = '';
        throw new Error(tail ? `${why}\n${tail}` : why);
      }
      if (r.op === 'cb') {
        // native -> JS callback (Python only)
        applyNodes(r.nodes);
        const fn = r.iter !== undefined ? () => { const x = iters.get(r.iter).next(); return { done: !!x.done, value: x.value }; } : callbacks.get(r.fn);
        const { enc: e2, flush: f2 } = encoder();
        let reply;
        try {
          const out = fn(...(r.args ?? []).map(dec));
          if (out instanceof Promise) throw new Error('bridge: async callbacks are only available from async functions');
          reply = { ok: true, value: e2(out) };
        } catch (err) {
          reply = { ok: false, error: { kind: err?.name ?? 'Error', message: String(err?.message ?? err), fields: errFields(err) } };
        }
        reply.nodes = f2();
        send(reply);
        continue;
      }
      nativeMs = r.ms ?? 0;
      deferred = 0;
      if (r.deferredError) {
        const d = r.deferredError;
        counted += nativeMs * (cfg.factor ?? 1);
        throw makeError({ ...d, message: `An earlier call to ${d.name} failed: ${d.message}` });
      }
      if (r.nodes) applyNodes(r.nodes);
      if (r.sync && args)
        r.sync.forEach((v, i) => {
          if (v === null || v === undefined) return;
          syncInto(args[i], dec(v));
          const e = arrCache.get(args[i]);
          if (e?.id) rememberArray(args[i], e.id); // the native copy changed the same way
        });
      counted += nativeMs * (cfg.factor ?? 1);
      if (!r.ok) throw makeError(r.error);
      return dec(r.value);
    }
  }

  async function roundTripAsync(msg, args, cache = false) {
    // Like roundTrip, but JS callbacks may return promises (awaited between reads).
    if (!proc) start();
    encodeArgs(msg, args, cache);
    send(msg);
    let awaited = 0;
    for (;;) {
      const line = readLine();
      const r = JSON.parse(line);
      if (r.crash !== undefined) {
        // reuse the sync path's message
        buf = Buffer.concat([Buffer.from(line + '\n'), buf]);
        return roundTripTail();
      }
      if (r.op === 'cb') {
        applyNodes(r.nodes);
        const fn = r.iter !== undefined ? () => { const x = iters.get(r.iter).next(); return x instanceof Promise ? x.then((y) => ({ done: !!y.done, value: y.value })) : { done: !!x.done, value: x.value }; } : callbacks.get(r.fn);
        const { enc: e2, flush: f2 } = encoder();
        let reply;
        const a0 = realNow();
        try {
          reply = { ok: true, value: e2(await fn(...(r.args ?? []).map(dec))) };
        } catch (err) {
          reply = { ok: false, error: { kind: err?.name ?? 'Error', message: String(err?.message ?? err), fields: errFields(err) } };
        }
        awaited += realNow() - a0;
        reply.nodes = f2();
        send(reply);
        continue;
      }
      deferred = 0;
      if (r.deferredError) throw makeError({ ...r.deferredError, message: `An earlier call to ${r.deferredError.name} failed: ${r.deferredError.message}` });
      if (r.nodes) applyNodes(r.nodes);
      if (r.sync) r.sync.forEach((v, i) => v !== null && v !== undefined && syncInto(args[i], dec(v)));
      counted += (r.ms ?? 0) * (cfg.factor ?? 1) + awaited; // awaited = the test's own async callbacks
      if (!r.ok) throw makeError(r.error);
      return dec(r.value);
    }
  }
  function roundTripTail() {
    // a crash line is at the head of the buffer: let roundTrip format it
    return roundTrip({ op: 'noop' }, []);
  }

  function unsupported(name) {
    const e = byName.get(name);
    if (e?.unsupported) throw new Error(`${name} isn't available in ${cfg.label} yet: ${e.unsupported}. Switch to TypeScript or JavaScript for this level.`);
  }

  function makeError(e) {
    const C = errorClasses.get(e?.kind) ?? ERRORS[e?.kind] ?? Error;
    let err;
    if (errorClasses.has(e?.kind) && Array.isArray(e.args)) {
      try {
        err = Reflect.construct(C, e.args.map(dec)); // the question's own error class, built by its constructor
      } catch {
        err = undefined;
      }
    }
    if (err) {
      /* built */
    } else if (errorClasses.has(e?.kind)) {
      err = Object.create(C.prototype);
      Object.defineProperty(err, 'message', { value: e.message ?? '', writable: true, configurable: true });
      Object.defineProperty(err, 'name', { value: e.kind, writable: true, configurable: true });
    } else err = new C(e?.message ?? 'error');
    for (const [k, x] of Object.entries(e?.fields ?? {})) if (!(k in err) || err[k] === undefined) err[k] = dec(x);
    err.stack = `${e?.kind ?? 'Error'}: ${err.message}${e?.trace ? '\n' + e.trace : ''}`;
    return err;
  }
  const errFields = (err) => {
    const f = {};
    if (err && typeof err === 'object') for (const k of Object.keys(err)) if (k !== 'message' && k !== 'stack') f[k] = encoder().enc(err[k]);
    return f;
  };

  const methodCache = new Map();
  const api = {
    /** after every test: free what the test dropped (called from the generated src/index.ts) */
    async afterTest() {
      if (nodeRefs.size <= 50_000) return;
      // WeakRef targets touched during a job stay alive until that job ends, and vitest runs a file's
      // synchronous tests back to back: step out to a new macrotask first, then collect and sweep.
      await new Promise((r) => setImmediate(r));
      sweep();
      if (process.env.QB_DEBUG_MEM) console.error(`[qb-mem] heap=${Math.round(process.memoryUsage().heapUsed / 1048576)}MB nodes=${nodeRefs.size}`);
    },
    errors(classes) {
      for (const [k, C] of Object.entries(classes)) errorClasses.set(k, C);
    },
    nodes(classes) {
      for (const [k, C] of Object.entries(classes)) {
        nodeClasses.set(k, C);
        nodeClassNames.set(C, k);
        const fields = nodeFieldsOf.get(k);
        if (fields && !Object.getOwnPropertyDescriptor(C.prototype, fields[0] ?? '')) {
          trackNodeClass(C, fields);
          trackedClasses.add(k);
        }
      }
    },
    classes(classes) {
      for (const [k, C] of Object.entries(classes)) userClasses.set(k, C);
    },
    call(name, args) {
      unsupported(name);
      const e = byName.get(name);
      if (e?.generator) return roundTrip({ op: 'call', name }, args);
      if (canDefer(e?.ret, name, args)) return sendDeferred({ op: 'call', name, args });
      return coerce(roundTrip({ op: 'call', name }, args, !e?.volatile), e?.ret);
    },
    async callAsync(name, args) {
      unsupported(name);
      const e = byName.get(name);
      return coerce(await roundTripAsync({ op: 'call', name }, args, !e?.volatile), e?.ret);
    },
    construct(self, cls, args) {
      unsupported(cls);
      const v = roundTrip({ op: 'new', cls }, args);
      const h = v?.$h ?? v?.__qbh;
      const s = v && v.__qbh !== undefined ? v : null;
      const id = s ? s.__qbh : h;
      Object.defineProperty(self, '__qbh', { value: id });
      Object.defineProperty(self, '__qbgen', { value: generation });
      handles.set(id, self);
    },
    method(self, name, args) {
      const cls = self.constructor.name;
      const mk = cls + '.' + name;
      let m = methodCache.get(mk);
      if (m === undefined) methodCache.set(mk, (m = byName.get(cls)?.methods?.find((x) => x.name === name && !x.static) ?? null));
      if (self.__qbgen !== generation) throw new Error(`This ${cls} object was lost when your program crashed earlier.`);
      if (m && !m.generator && canDefer(m.ret, name, args)) return sendDeferred({ op: 'method', h: self.__qbh, name, args });
      const v = roundTrip({ op: 'method', h: self.__qbh, name }, args, !!m && !m.volatile);
      if (m?.generator) return v;
      return m ? coerce(v, m.ret?.t === 'this' ? null : m.ret) : v;
    },
    async methodAsync(self, name, args) {
      const cls = self.constructor.name;
      const m = byName.get(cls)?.methods?.find((x) => x.name === name && !x.static);
      const v = await roundTripAsync({ op: 'method', h: self.__qbh, name }, args);
      return m ? coerce(v, m.ret) : v;
    },
    static(cls, name, args) {
      unsupported(cls);
      const m = byName.get(cls)?.methods?.find((x) => x.name === name && x.static);
      const v = roundTrip({ op: 'static', cls, name }, args);
      return m ? coerce(v, m.ret) : v;
    },
    get(self, name) {
      const cls = self.constructor.name;
      const e = byName.get(cls);
      const t = e?.methods?.find((x) => x.name === name && x.getter)?.ret ?? e?.fields?.find((f) => f.name === name)?.type;
      return coerce(roundTrip({ op: 'get', h: self.__qbh, name }, []), t);
    },
  };
  for (const k of ['call', 'callAsync', 'construct', 'method', 'methodAsync', 'static', 'get']) api[k] = timed(api[k]);
  return api;
}
