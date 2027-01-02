// Records what values actually flow through every export while the reference solution passes its tests.
// Used once per question (tools/record.mjs) to decide int vs long vs double, element kinds, etc.
// Writes globalThis.__QB_REC (slot -> kind) to a JSON file when the test file finishes.
import { writeFileSync, readFileSync, existsSync } from 'node:fs';

const REC = (globalThis.__QB_REC ??= {});
const INT32 = 2 ** 31 - 1;

function blank() {
  return { n: 0 };
}

/** Merges the runtime kind of `v` into descriptor `d` (depth-limited). */
function see(d, v, classes, depth = 0) {
  d.n++;
  if (v === null) return void (d.nul = true);
  if (v === undefined) return void (d.undef = true);
  const t = typeof v;
  if (t === 'number') {
    if (Number.isInteger(v)) {
      d.int = true;
      const a = Math.abs(v);
      if (a > (d.max ?? 0)) d.max = a;
      if (a > INT32) d.long = true;
    } else if (Number.isFinite(v)) d.float = true;
    else d.nonfinite = true;
    return;
  }
  if (t === 'string') return void (d.str = true);
  if (t === 'boolean') return void (d.bool = true);
  if (t === 'bigint') return void (d.bigint = true);
  if (t === 'function') {
    const cls = classes.get(v);
    if (cls) return void (d.classref = cls);
    return void (d.fn = true);
  }
  if (depth > 6) return void (d.deep = true);
  if (Array.isArray(v)) {
    d.arr ??= blank();
    const lim = Math.min(v.length, 200);
    for (let i = 0; i < lim; i++) see(d.arr, v[i], classes, depth + 1);
    if (v.length > (d.maxLen ?? 0)) d.maxLen = v.length;
    return;
  }
  if (v instanceof Map) {
    d.map ??= { k: blank(), v: blank() };
    let i = 0;
    for (const [k, x] of v) {
      if (i++ > 100) break;
      see(d.map.k, k, classes, depth + 1);
      see(d.map.v, x, classes, depth + 1);
    }
    return;
  }
  if (v instanceof Set) {
    d.set ??= blank();
    let i = 0;
    for (const x of v) {
      if (i++ > 100) break;
      see(d.set, x, classes, depth + 1);
    }
    return;
  }
  if (typeof v[Symbol.iterator] === 'function' || typeof v.next === 'function') return void (d.iter = true);
  if (v instanceof Promise) return void (d.promise = true);
  const name = classes.get(v.constructor);
  if (name) {
    (d.inst ??= {})[name] = true;
    // also record the instance's fields (nodes built by the given helpers never pass through our constructor)
    if (depth < 8) for (const k of Object.keys(v)) see(slot(`${name}.field:${k}`), v[k], classes, depth + 1);
    return;
  }
  d.obj ??= {};
  for (const k of Object.keys(v).slice(0, 40)) see((d.obj[k] ??= blank()), v[k], classes, depth + 1);
}

/** Cheap content hash of an array (nested arrays and objects by identity). */
function arrHash(a, idOf) {
  let h = a.length | 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    let k;
    if (typeof x === 'number') k = Number.isInteger(x) ? x | 0 : Math.round(x * 1e6) | 0;
    else if (typeof x === 'string') {
      k = x.length;
      for (let j = 0; j < Math.min(x.length, 16); j++) k = (k * 31 + x.charCodeAt(j)) | 0;
    } else if (x && typeof x === 'object') k = idOf ? idOf(x) * 7919 : 1;
    else k = x === true ? 3 : x === false ? 5 : x === null ? 7 : 11;
    h = (Math.imul(h, 1000003) ^ k) | 0;
  }
  return h;
}
/** Fingerprint of every exported-class instance and array reachable from `args` (fields + identities). */
function fingerprint(args, classes, cap = 400000) {
  const ids = new Map();
  const parts = [];
  const stack = [...args];
  let n = 0;
  const idOf = (o) => {
    let i = ids.get(o);
    if (i === undefined) {
      i = ids.size;
      ids.set(o, i);
      stack.push(o);
    }
    return i;
  };
  let hasNodes = false;
  for (const a of args) if (Array.isArray(a)) hasNodes = true;
  while (stack.length && n++ < cap) {
    const v = stack.pop();
    if (!v || typeof v !== 'object') continue;
    if (Array.isArray(v)) {
      // arrays: their contents are part of the fingerprint (in-place edits count as changes)
      parts.push('A' + idOf(v) + ':' + arrHash(v, idOf));
      continue;
    }
    if (!classes.get(v.constructor)) continue;
    hasNodes = true;
    const me = idOf(v);
    const row = [me];
    for (const k of Object.keys(v)) {
      const x = v[k];
      if (x && typeof x === 'object') row.push(k, Array.isArray(x) ? `[${x.map((y) => (y && typeof y === 'object' ? '#' + idOf(y) : String(y))).join(',')}]` : '#' + idOf(x));
      else row.push(k, String(x));
    }
    parts.push(row.join('|'));
  }
  return hasNodes ? parts.join(';') : null;
}
const fpCount = new Map();
const lastSeen = new WeakMap(); // big array -> {key, hash} at the end of its last call
const volCount = new Map();
function checkReuse(key, args) {
  const c = volCount.get(key) ?? 0;
  if (c >= 60) return;
  args.forEach((a, i) => {
    if (!Array.isArray(a) || a.length < 1000) return;
    const prev = lastSeen.get(a);
    if (prev && prev.key === key) {
      volCount.set(key, c + 1);
      const d = slot(`${key}#${i}#reuse`);
      d.n++;
      if (deepHash(a) !== prev.hash) d.bool = true; // the test changed it between calls
    }
  });
}
function rememberArgs(key, args) {
  const c = volCount.get(key) ?? 0;
  if (c >= 60) return;
  args.forEach((a) => {
    if (Array.isArray(a) && a.length >= 1000) lastSeen.set(a, { key, hash: deepHash(a) });
  });
}
function deepHash(a) {
  let h = arrHash(a);
  for (let i = 0; i < a.length; i++) if (Array.isArray(a[i])) h = (Math.imul(h, 31) ^ arrHash(a[i])) | 0;
  return h;
}
function beforeCall(key, args, classes) {
  const c = fpCount.get(key) ?? 0;
  if (c >= 30 || !args.some((a) => a && typeof a === 'object')) return null;
  const f = fingerprint(args, classes);
  if (f === null) return null;
  fpCount.set(key, c + 1);
  return f;
}
function afterCall(key, args, classes, before) {
  if (before === null) return;
  const after = fingerprint(args, classes);
  const d = slot(`${key}#mutates`);
  d.n++;
  if (after !== before) d.bool = true;
}

function slot(key) {
  return (REC[key] ??= blank());
}

/** Wraps a module namespace so every export call / construction / method call is recorded. */
export function wrapModule(M) {
  const classes = new Map();
  for (const [k, v] of Object.entries(M)) if (typeof v === 'function' && /^class\b/.test(Function.prototype.toString.call(v))) classes.set(v, k);
  const out = {};
  for (const [name, v] of Object.entries(M)) {
    if (classes.has(v)) {
      const proto = v.prototype;
      for (const m of Object.getOwnPropertyNames(proto)) {
        if (m === 'constructor') continue;
        const desc = Object.getOwnPropertyDescriptor(proto, m);
        if (typeof desc.value === 'function') {
          const orig = desc.value;
          proto[m] = function (...args) {
            let r;
            checkReuse(`${name}.${m}`, args);
            const fp = beforeCall(`${name}.${m}`, args, classes);
            try {
              r = orig.apply(this, args);
              afterCall(`${name}.${m}`, args, classes, fp);
              rememberArgs(`${name}.${m}`, args);
            } catch (e) {
              slot(`${name}.${m}#throws`).n++;
              args.forEach((a, i) => see(slot(`${name}.${m}#${i}!throw`), a, classes));
              throw e;
            }
            args.forEach((a, i) => see(slot(`${name}.${m}#${i}`), a, classes));
            if (r instanceof Promise) r.then((x) => see(slot(`${name}.${m}#ret`), x, classes), () => {});
            else see(slot(`${name}.${m}#ret`), r, classes);
            return r;
          };
        } else if (desc.get) {
          const g = desc.get;
          Object.defineProperty(proto, m, { ...desc, get() { const r = g.call(this); see(slot(`${name}.${m}#get`), r, classes); return r; } });
        }
      }
      for (const s of Object.getOwnPropertyNames(v)) {
        if (['length', 'name', 'prototype'].includes(s)) continue;
        const sd = Object.getOwnPropertyDescriptor(v, s);
        if (typeof sd.value === 'function') {
          const orig = sd.value;
          v[s] = function (...args) {
            let r;
            try {
              r = orig.apply(this, args);
            } catch (e) {
              args.forEach((a, i) => see(slot(`${name}::${s}#${i}!throw`), a, classes));
              throw e;
            }
            args.forEach((a, i) => see(slot(`${name}::${s}#${i}`), a, classes));
            see(slot(`${name}::${s}#ret`), r, classes);
            return r;
          };
        }
      }
      out[name] = new Proxy(v, {
        construct(target, args, nt) {
          let inst;
          try {
            inst = Reflect.construct(target, args, nt);
          } catch (e) {
            slot(`${name}.constructor#throws`).n++;
            args.forEach((a, i) => see(slot(`${name}.constructor#${i}!throw`), a, classes));
            throw e;
          }
          args.forEach((a, i) => see(slot(`${name}.constructor#${i}`), a, classes));
          for (const f of Object.keys(inst)) see(slot(`${name}.field:${f}`), inst[f], classes);
          return inst;
        },
      });
      classes.set(out[name], name);
    } else if (typeof v === 'function') {
      out[name] = function (...args) {
        let r;
        checkReuse(name, args);
        const fp = beforeCall(name, args, classes);
        try {
          r = v.apply(this, args);
          afterCall(name, args, classes, fp);
          rememberArgs(name, args);
        } catch (e) {
          slot(`${name}#throws`).n++;
          args.forEach((a, i) => see(slot(`${name}#${i}!throw`), a, classes));
          throw e;
        }
        args.forEach((a, i) => see(slot(`${name}#${i}`), a, classes));
        if (r instanceof Promise) r.then((x) => see(slot(`${name}#ret`), x, classes), () => {});
        else see(slot(`${name}#ret`), r, classes);
        return r;
      };
    } else {
      out[name] = v;
    }
  }
  return out;
}

/** Called from afterAll: merges this run into the question's record file. */
export function flush(file) {
  let prev = {};
  if (existsSync(file)) prev = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, JSON.stringify(mergeRec(prev, REC)));
}

function mergeD(a, b) {
  if (!a) return b;
  if (!b) return a;
  const o = { ...a, n: (a.n ?? 0) + (b.n ?? 0) };
  for (const k of ['nul', 'undef', 'int', 'long', 'float', 'nonfinite', 'str', 'bool', 'bigint', 'fn', 'iter', 'promise', 'deep']) if (b[k]) o[k] = true;
  o.max = Math.max(a.max ?? 0, b.max ?? 0) || undefined;
  o.maxLen = Math.max(a.maxLen ?? 0, b.maxLen ?? 0) || undefined;
  if (b.classref) o.classref = b.classref;
  if (a.arr || b.arr) o.arr = mergeD(a.arr, b.arr);
  if (a.set || b.set) o.set = mergeD(a.set, b.set);
  if (a.map || b.map) o.map = { k: mergeD(a.map?.k, b.map?.k), v: mergeD(a.map?.v, b.map?.v) };
  if (a.inst || b.inst) o.inst = { ...a.inst, ...b.inst };
  if (a.obj || b.obj) {
    o.obj = { ...a.obj };
    for (const [k, v] of Object.entries(b.obj ?? {})) o.obj[k] = mergeD(o.obj[k], v);
  }
  return o;
}
function mergeRec(a, b) {
  const o = { ...a };
  for (const [k, v] of Object.entries(b)) o[k] = mergeD(o[k], v);
  return o;
}
