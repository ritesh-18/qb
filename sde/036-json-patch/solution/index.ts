export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
type JsonObject = { [key: string]: JsonValue };

export type Operation =
  | { op: 'add'; path: string; value: JsonValue }
  | { op: 'remove'; path: string }
  | { op: 'replace'; path: string; value: JsonValue }
  | { op: 'test'; path: string; value: JsonValue };

export class PatchError extends Error {
  constructor(message: string, readonly index: number) {
    super(message);
    this.name = 'PatchError';
  }
}

export interface Conflict {
  path: string;
  base: JsonValue | undefined;
  ours: JsonValue | undefined;
  theirs: JsonValue | undefined;
}

const isObject = (v: unknown): v is JsonObject => typeof v === 'object' && v !== null && !Array.isArray(v);

export function deepEqual(a: JsonValue | undefined, b: JsonValue | undefined): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  if (isObject(a) && isObject(b)) {
    const ka = Object.keys(a);
    return ka.length === Object.keys(b).length && ka.every((k) => Object.hasOwn(b, k) && deepEqual(a[k], b[k]));
  }
  return false;
}

// JSON Pointer (RFC 6901): "~" -> "~0", "/" -> "~1"
const escape = (key: string) => key.replace(/~/g, '~0').replace(/\//g, '~1');
const unescape = (seg: string) => seg.replace(/~1/g, '/').replace(/~0/g, '~');
const join = (base: string, key: string | number) => `${base}/${escape(String(key))}`;

function parsePointer(path: string): string[] {
  if (path === '') return [];
  if (!path.startsWith('/')) throw new Error(`invalid path: ${path}`);
  return path.slice(1).split('/').map(unescape);
}

// ---------- L1: diff ----------

export function diff(a: JsonValue, b: JsonValue): Operation[] {
  const ops: Operation[] = [];
  walk(a, b, '', ops);
  return ops;
}

function walk(a: JsonValue, b: JsonValue, path: string, ops: Operation[]): void {
  if (deepEqual(a, b)) return;
  if (!isObject(a) || !isObject(b)) {
    ops.push({ op: 'replace', path, value: b }); // primitives, arrays and type changes
    return;
  }
  for (const key of Object.keys(a)) if (!Object.hasOwn(b, key)) ops.push({ op: 'remove', path: join(path, key) });
  for (const key of Object.keys(b)) {
    if (!Object.hasOwn(a, key)) ops.push({ op: 'add', path: join(path, key), value: b[key]! });
    else walk(a[key]!, b[key]!, join(path, key), ops);
  }
}

// ---------- L2: apply ----------

const clone = <T extends JsonValue>(v: T): T => structuredClone(v);

function arrayIndex(seg: string, length: number, allowEnd: boolean, i: number): number {
  if (allowEnd && seg === '-') return length;
  if (!/^(0|[1-9]\d*)$/.test(seg)) throw new PatchError(`invalid array index: ${seg}`, i);
  const idx = Number(seg);
  if (idx > length || (!allowEnd && idx === length)) throw new PatchError(`array index out of bounds: ${seg}`, i);
  return idx;
}

/** Walks to the parent of the last segment. */
function parentOf(doc: JsonValue, segs: string[], i: number): JsonValue {
  let cur = doc;
  for (const seg of segs.slice(0, -1)) {
    if (Array.isArray(cur)) cur = cur[arrayIndex(seg, cur.length, false, i)]!;
    else if (isObject(cur) && Object.hasOwn(cur, seg)) cur = cur[seg]!;
    else throw new PatchError(`path not found: /${segs.join('/')}`, i);
  }
  return cur;
}

function get(doc: JsonValue, segs: string[], i: number): JsonValue {
  if (segs.length === 0) return doc;
  const parent = parentOf(doc, segs, i);
  const last = segs[segs.length - 1]!;
  if (Array.isArray(parent)) return parent[arrayIndex(last, parent.length, false, i)]!;
  if (isObject(parent) && Object.hasOwn(parent, last)) return parent[last]!;
  throw new PatchError(`path not found: /${segs.join('/')}`, i);
}

/** Applies one op in place and returns the (possibly new) root. */
function applyOne(doc: JsonValue, op: Operation, i: number): JsonValue {
  let segs: string[];
  try {
    segs = parsePointer(op.path);
  } catch (e) {
    throw new PatchError((e as Error).message, i);
  }
  if (op.op === 'test') {
    if (!deepEqual(get(doc, segs, i), op.value)) throw new PatchError(`test failed at ${op.path}`, i);
    return doc;
  }
  if (segs.length === 0) {
    if (op.op === 'remove') throw new PatchError('cannot remove the root', i);
    return clone(op.value);
  }
  const parent = parentOf(doc, segs, i);
  const last = segs[segs.length - 1]!;
  if (Array.isArray(parent)) {
    if (op.op === 'add') parent.splice(arrayIndex(last, parent.length, true, i), 0, clone(op.value));
    else if (op.op === 'remove') parent.splice(arrayIndex(last, parent.length, false, i), 1);
    else parent[arrayIndex(last, parent.length, false, i)] = clone(op.value);
  } else if (isObject(parent)) {
    if (op.op !== 'add' && !Object.hasOwn(parent, last)) throw new PatchError(`path not found: ${op.path}`, i);
    if (op.op === 'remove') delete parent[last];
    else parent[last] = clone(op.value);
  } else {
    throw new PatchError(`cannot apply ${op.op} inside a primitive at ${op.path}`, i);
  }
  return doc;
}

/** Applies a patch to a copy. The input is never modified, so a failed patch has no effect. */
export function apply(doc: JsonValue, patch: Operation[]): JsonValue {
  let out = clone(doc);
  patch.forEach((op, i) => {
    out = applyOne(out, op, i);
  });
  return out;
}

// ---------- L3: invert and three-way merge ----------

/** Returns a patch that undoes `patch` when applied to apply(doc, patch). */
export function invert(doc: JsonValue, patch: Operation[]): Operation[] {
  let cur = clone(doc);
  const inverse: Operation[] = [];
  patch.forEach((op, i) => {
    const segs = parsePointer(op.path);
    if (op.op === 'add') {
      const parent = segs.length ? parentOf(cur, segs, i) : undefined;
      const last = segs[segs.length - 1];
      if (segs.length === 0) inverse.push({ op: 'replace', path: '', value: cur });
      else if (Array.isArray(parent)) {
        const idx = arrayIndex(last!, parent.length, true, i);
        inverse.push({ op: 'remove', path: join(op.path.slice(0, op.path.lastIndexOf('/')), idx) });
      } else if (isObject(parent) && Object.hasOwn(parent, last!)) {
        inverse.push({ op: 'replace', path: op.path, value: clone(parent[last!]!) });
      } else inverse.push({ op: 'remove', path: op.path });
    } else if (op.op === 'remove') {
      inverse.push({ op: 'add', path: op.path, value: clone(get(cur, segs, i)) });
    } else if (op.op === 'replace') {
      inverse.push({ op: 'replace', path: op.path, value: clone(get(cur, segs, i)) });
    } // 'test' changes nothing, so it needs no inverse
    cur = applyOne(cur, op, i);
  });
  return inverse.reverse();
}

export function merge3(
  base: JsonValue,
  ours: JsonValue,
  theirs: JsonValue,
): { merged: JsonValue; conflicts: Conflict[] } {
  const conflicts: Conflict[] = [];
  const merged = mergeValue(base, ours, theirs, '', conflicts);
  return { merged: merged === undefined ? null : merged, conflicts };
}

type Maybe = JsonValue | undefined; // undefined = key is missing

function mergeValue(base: Maybe, ours: Maybe, theirs: Maybe, path: string, conflicts: Conflict[]): Maybe {
  if (deepEqual(ours, theirs)) return ours;
  if (deepEqual(base, ours)) return theirs; // only they changed it
  if (deepEqual(base, theirs)) return ours; // only we changed it
  if (isObject(ours) && isObject(theirs)) {
    const b = isObject(base) ? base : {};
    const out: JsonObject = {};
    const keys = [...new Set([...Object.keys(b), ...Object.keys(ours), ...Object.keys(theirs)])];
    for (const key of keys) {
      const v = mergeValue(b[key], ours[key], theirs[key], join(path, key), conflicts);
      if (v !== undefined) out[key] = v;
    }
    return out;
  }
  conflicts.push({ path, base, ours, theirs });
  return ours; // keep our side and report it
}
