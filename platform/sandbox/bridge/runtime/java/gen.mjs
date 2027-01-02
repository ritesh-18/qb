// Java code generation for the language bridge: starter Solution.java, and the per-question glue
// (QbTypes.java: node + record classes; QbGlue.java: typed dispatch) compiled with the learner's files.
import { writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const PRIM = { int: 'int', long: 'long', double: 'double', bool: 'boolean' };
const JAVA_KEYWORDS = new Set('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while var record yield true false null'.split(' '));
/** A TypeScript name that is a Java keyword gets a trailing underscore (default -> default_). */
export const javaName = (n) => (JAVA_KEYWORDS.has(n) ? `${n}_` : n);
const BOX = { int: 'Integer', long: 'Long', double: 'Double', bool: 'Boolean' };

export function resolveT(t, spec) {
  let g = 0;
  while (t?.t === 'ref' && spec.types[t.name]?.kind === 'alias' && g++ < 20) t = spec.types[t.name].type;
  return t;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Type model shared by the starter and the glue. J(t) -> { decl, dec(expr), enc(expr), box }
 * Converters are emitted once per type as static methods d_N / e_N.
 */
class JavaTypes {
  constructor(spec) {
    this.spec = spec;
    this.nodes = new Map(spec.exports.filter((e) => e.kind === 'class' && e.role === 'node').map((e) => [e.name, e]));
    this.userClasses = new Set(spec.exports.filter((e) => e.kind === 'class' && e.role !== 'node' && e.user).map((e) => e.name));
    this.structs = new Map(); // name -> fields (type models)
    this.convs = new Map(); // key -> {decl, d, e, code}
    this.n = 0;
  }

  /** returns {decl, key, box}; registers converters */
  J(t, hint = 'Value') {
    const spec = this.spec;
    t = resolveT(t, spec);
    if (!t) throw new Error('missing type');
    switch (t.t) {
      case 'int':
      case 'long':
      case 'double':
      case 'bool':
        return this.prim(t.t);
      case 'string':
      case 'literal':
        return this.reg('str', 'String', 'String', '(String) v', 'x');
      case 'void':
      case 'undefined':
        return { decl: 'void', key: 'void', box: 'Void' };
      case 'nullable': {
        const of = resolveT(t.of, spec);
        if (PRIM[of?.t]) {
          const p = this.prim(of.t);
          return this.reg(`opt_${of.t}`, BOX[of.t], BOX[of.t], `v == null || Qb.isUndef(v) ? null : ${p.dv('v')}`, `x == null ? null : ${p.ev(`x`)}`);
        }
        const inner = this.J(of, hint);
        return this.reg(`opt_${inner.key}`, inner.decl, inner.box, `v == null || Qb.isUndef(v) ? null : d_${inner.key}(v)`, `x == null ? null : e_${inner.key}(x)`);
      }
      case 'array':
        return this.arr(this.J(t.of, hint));
      case 'tuple': {
        const items = t.items.map((x) => resolveT(x, spec));
        const same = items.every((x) => JSON.stringify(x) === JSON.stringify(items[0]));
        if (same) return this.arr(this.J(items[0], hint));
        // numbers with some nullable: Integer[] / Long[] / Double[]
        const base = items.map((x) => (x.t === 'nullable' ? resolveT(x.of, spec) : x));
        if (base.every((x) => PRIM[x.t] && x.t !== 'bool')) {
          const widest = base.some((x) => x.t === 'double') ? 'double' : base.some((x) => x.t === 'long') ? 'long' : 'int';
          const anyNull = items.some((x) => x.t === 'nullable');
          return this.arr(anyNull ? this.J({ t: 'nullable', of: { t: widest } }) : this.prim(widest));
        }
        return this.reg('anyarr', 'Object[]', 'Object[]', 'Qb.anyArr(v)', 'Qb.any(x)');
      }
      case 'ref': {
        if (this.nodes.has(t.name)) return this.reg(`node_${t.name}`, t.name, t.name, `(${t.name}) Qb.nodeOf(v)`, 'Qb.nodeVal(x)');
        if (this.userClasses.has(t.name)) return this.reg(`h_${t.name}`, t.name, t.name, `(${t.name}) Qb.handleOf(v)`, `Qb.handleVal(x, "${t.name}")`);
        const d = spec.types[t.name];
        if (d?.kind === 'struct') return this.struct(t.name, d.fields);
        throw new Error(`unsupported type ${t.name}`);
      }
      case 'obj':
        return this.struct(hint, t.fields);
      case 'map': {
        const k = this.J(t.k, hint + 'Key');
        const v = this.J(t.v, hint + 'Val');
        const key = `map_${k.key}_${v.key}`;
        return this.reg(
          key,
          `Map<${k.box}, ${v.box}>`,
          `Map<${k.box}, ${v.box}>`,
          `Qb.mapOf(v, (kk) -> ${k.boxDec('kk')}, (vv) -> ${v.boxDec('vv')})`,
          `Qb.encMap(x, (kk) -> ${k.boxEnc(`((${k.box}) kk)`)}, (vv) -> ${v.boxEnc(`((${v.box}) vv)`)})`,
        );
      }
      case 'record': {
        const v = this.J(t.v, hint + 'Val');
        return this.reg(`rec_${v.key}`, `Map<String, ${v.box}>`, `Map<String, ${v.box}>`, `Qb.recOf(v, (vv) -> ${v.boxDec('vv')})`, `Qb.encRec(x, (vv) -> ${v.boxEnc(`((${v.box}) vv)`)})`);
      }
      case 'set': {
        const e = this.J(t.of, hint);
        return this.reg(`set_${e.key}`, `Set<${e.box}>`, `Set<${e.box}>`, `Qb.setOf(v, (ee) -> ${e.boxDec('ee')})`, `Qb.encSet(x, (ee) -> ${e.boxEnc(`((${e.box}) ee)`)})`);
      }
      default:
        throw new Error(`unsupported type ${t.t}`);
    }
  }

  prim(p) {
    const dec = { int: 'Qb.toInt(v)', long: 'Qb.toLong(v)', double: 'Qb.num(v)', bool: 'Qb.bool(v)' }[p];
    const enc = { int: 'Long.valueOf(x)', long: 'Long.valueOf(x)', double: 'Double.valueOf(x)', bool: 'Boolean.valueOf(x)' }[p];
    const m = this.reg(p, PRIM[p], BOX[p], dec, enc);
    m.dv = (e) => `d_${p}(${e})`;
    m.ev = (e) => `e_${p}(${e})`;
    // boxed element use (collections): may be null
    m.boxDec = (e) => `(${e} == null ? null : (${BOX[p]}) d_${p}(${e}))`;
    m.boxEnc = (e) => `(${e} == null ? null : e_${p}(${e}))`;
    return m;
  }

  arr(el) {
    if (el.decl.includes('<')) {
      // generic element: List<...> (Java can't make generic arrays)
      return this.reg(`list_${el.key}`, `List<${el.box}>`, `List<${el.box}>`, `Qb.listOf(v, (ee) -> ${el.boxDec('ee')})`, `Qb.encList(x, (ee) -> ${el.boxEnc(`((${el.box}) ee)`)})`);
    }
    const key = `arr_${el.key}`;
    if (this.convs.has(key)) return this.convs.get(key);
    const base = el.decl.replace(/\[\]/g, '');
    const dims = (el.decl.match(/\[\]/g) ?? []).length + 1;
    const alloc = `new ${base}[l.size()]${'[]'.repeat(dims - 1)}`;
    const code = [
      `  static ${el.decl}[] d_${key}(Object v) {`,
      `    if (v == null || Qb.isUndef(v)) return null;`,
      `    if (Qb.isArrRef(v)) return (${el.decl}[]) Qb.arrGet(v);`,
      `    if (Qb.isArrSet(v)) return Qb.arrPut(v, d_${key}(Qb.arrInner(v)));`,
      `    List<?> l = (List<?>) v;`,
      `    ${el.decl}[] a = ${alloc};`,
      `    for (int i = 0; i < a.length; i++) a[i] = d_${el.key}(l.get(i));`,
      `    return a;`,
      `  }`,
      `  static Object e_${key}(${el.decl}[] x) {`,
      `    if (x == null) return null;`,
      `    ArrayList<Object> l = new ArrayList<>(x.length);`,
      `    for (${el.decl} e : x) l.add(e_${el.key}(e));`,
      `    return l;`,
      `  }`,
    ].join('\n');
    const m = { decl: `${el.decl}[]`, key, box: `${el.decl}[]`, code };
    m.boxDec = (e) => `d_${key}(${e})`;
    m.boxEnc = (e) => `e_${key}(${e})`;
    this.convs.set(key, m);
    return m;
  }

  struct(name, fields) {
    name = /^[A-Z]/.test(name) ? name : cap(name);
    const key = `st_${name}`;
    if (this.convs.has(key)) return this.convs.get(key);
    const placeholder = { decl: name, key, box: name, code: '' };
    placeholder.boxDec = (e) => `d_${key}(${e})`;
    placeholder.boxEnc = (e) => `e_${key}(${e})`;
    this.convs.set(key, placeholder);
    const fm = fields.map((f) => ({ name: f.name, m: this.J(f.optional && resolveT(f.type, this.spec)?.t !== 'nullable' ? { t: 'nullable', of: f.type } : f.type, name + cap(f.name)) }));
    this.structs.set(name, fm);
    placeholder.code = [
      `  static ${name} d_${key}(Object v) {`,
      `    if (v == null || Qb.isUndef(v)) return null;`,
      `    Map<?, ?> m = (Map<?, ?>) v;`,
      `    ${name} o = new ${name}();`,
      ...fm.map((f) => `    o.${f.name} = d_${f.m.key}(m.get("${f.name}"));`),
      `    return o;`,
      `  }`,
      `  static Object e_${key}(${name} x) {`,
      `    if (x == null) return null;`,
      `    LinkedHashMap<String, Object> m = new LinkedHashMap<>();`,
      ...fm.map((f) => `    m.put("${f.name}", e_${f.m.key}(x.${f.name}));`),
      `    return m;`,
      `  }`,
    ].join('\n');
    return placeholder;
  }

  reg(key, decl, box, dec, enc) {
    if (this.convs.has(key)) return this.convs.get(key);
    const code = [`  static ${decl} d_${key}(Object v) { return ${dec}; }`, `  static Object e_${key}(${decl} x) { return ${enc}; }`].join('\n');
    const m = { decl, key, box, code };
    m.boxDec = (e) => `d_${key}(${e})`;
    m.boxEnc = (e) => `e_${key}(${e})`;
    this.convs.set(key, m);
    return m;
  }
}

function javaDefault(p, m) {
  const d = p.default?.trim();
  if (d !== undefined) {
    if (d === 'null' || d === 'undefined') return PRIM[m.decl] ? (m.decl === 'boolean' ? 'false' : '0') : 'null';
    if (d === 'true' || d === 'false') return d;
    if (/^-?[\d_]+$/.test(d)) return m.decl === 'long' ? `${d.replace(/_/g, '')}L` : d.replace(/_/g, '');
    if (/^-?[\d_.]+(e-?\d+)?$/i.test(d)) return d.replace(/_/g, '');
    if (/^(['"]).*\1$/.test(d)) return JSON.stringify(d.slice(1, -1));
    if (d === '[]') return m.decl.endsWith('[]') ? `new ${m.decl.replace(/\[\]$/, '[0]')}` : /^List</.test(m.decl) ? 'new ArrayList<>()' : 'null';
    if (d === 'Infinity' || d === 'Number.POSITIVE_INFINITY') return m.decl === 'int' ? 'Integer.MAX_VALUE' : m.decl === 'long' ? 'Long.MAX_VALUE' : 'Double.POSITIVE_INFINITY';
    if (d === '-Infinity') return m.decl === 'int' ? 'Integer.MIN_VALUE' : m.decl === 'long' ? 'Long.MIN_VALUE' : 'Double.NEGATIVE_INFINITY';
  }
  if (m.decl === 'boolean') return 'false';
  if (PRIM[m.decl] || ['int', 'long', 'double'].includes(m.decl)) return '0';
  return 'null';
}

function userExports(spec) {
  const un = spec.languages?.java?.unsupported ?? {};
  return spec.exports.filter((e) => e.user && !un[e.name]);
}

// ── starter ─────────────────────────────────────────────────────────────────
function jdoc(text, indent) {
  if (!text) return [];
  return [`${indent}/**`, ...text.split('\n').map((l) => `${indent} * ${l}`.trimEnd()), `${indent} */`];
}

export function starter(spec, docs = {}) {
  const T = new JavaTypes(spec);
  const lines = [];
  const lang = spec.languages.java;
  lines.push('// Write your solution here. The tests call these methods; keep the class names and method signatures.');
  lines.push('// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.');
  lines.push('// TypeError and SyntaxError classes are provided too, for tests that expect those.');
  const nodes = spec.exports.filter((e) => e.kind === 'class' && e.role === 'node');
  const typesDecl = typesJava(spec, T, true);
  if (nodes.length || typesDecl.trim()) {
    lines.push('//');
    lines.push('// Provided for you (already defined; do not redefine):');
    for (const l of typesDecl.trim().split('\n')) lines.push(`//   ${l}`);
  }
  if (lang?.note) {
    lines.push('//');
    lines.push(`// Note: ${lang.note}`);
  }
  lines.push('import java.util.*;');
  lines.push('');
  const fns = userExports(spec).filter((e) => e.kind === 'function');
  if (fns.length) {
    lines.push('class Solution {');
    fns.forEach((e, i) => {
      if (i) lines.push('');
      const lv = spec.levels?.[e.name]?.join(', ');
      lines.push(...jdoc([lv ? `${lv}.` : '', docs[e.name] ?? ''].filter(Boolean).join(' '), '    '));
      const ret = T.J(e.ret, cap(e.name) + 'Result').decl;
      lines.push(`    public ${ret} ${javaName(e.name)}(${e.params.map((p) => `${T.J(p.type, cap(p.name)).decl} ${javaName(p.name)}`).join(', ')}) {`);
      lines.push(`        throw new UnsupportedOperationException("TODO");`);
      lines.push('    }');
    });
    lines.push('}');
  }
  for (const e of userExports(spec).filter((x) => x.kind === 'class')) {
    lines.push('');
    const lv = spec.levels?.[e.name]?.join(', ');
    lines.push(...jdoc([lv ? `${lv}.` : '', docs[e.name] ?? ''].filter(Boolean).join(' '), ''));
    lines.push(`class ${e.name} {`);
    for (const f of e.fields ?? []) {
      if (e.methods.some((m) => m.name === f.name)) continue;
      lines.push(`    public ${T.J(f.type, cap(f.name)).decl} ${javaName(f.name)}; // the tests read this field`);
    }
    lines.push(`    public ${e.name}(${e.ctor.params.map((p) => `${T.J(p.type, cap(p.name)).decl} ${javaName(p.name)}`).join(', ')}) {`);
    lines.push('    }');
    for (const m of e.methods) {
      lines.push('');
      const d = docs[`${e.name}.${m.name}`];
      if (d) lines.push(...jdoc(d, '    '));
      const ret = m.ret?.t === 'this' ? e.name : T.J(m.ret, cap(m.name) + 'Result').decl;
      const params = m.params.map((p) => `${T.J(p.type, cap(p.name)).decl} ${javaName(p.name)}`).join(', ');
      lines.push(`    public ${m.static ? 'static ' : ''}${ret} ${javaName(m.name)}(${params}) {${m.getter ? ' // a getter in TypeScript' : ''}`);
      lines.push(m.ret?.t === 'this' ? '        return this;' : '        throw new UnsupportedOperationException("TODO");');
      lines.push('    }');
    }
    lines.push('}');
  }
  return lines.join('\n') + '\n';
}

/** Node classes and record classes the learner's code can use (QbTypes.java). */
function typesJava(spec, T, forStarter = false) {
  const out = [];
  for (const e of spec.exports.filter((x) => x.kind === 'class' && x.role === 'node')) {
    const fields = e.fields.map((f) => {
      const r = resolveT(f.type, spec);
      const isRefs = r?.t === 'array' && T.nodes.has(resolveT(r.of, spec)?.name ?? resolveT(resolveT(r.of, spec)?.of, spec)?.name);
      let decl;
      if (isRefs) {
        const el = resolveT(r.of, spec);
        decl = `List<${el.t === 'nullable' ? resolveT(el.of, spec).name : el.name}>`;
      } else decl = T.J(f.type, cap(f.name)).decl;
      return { name: f.name, decl, isRefs };
    });
    if (forStarter) {
      out.push(`class ${e.name} { ${fields.map((f) => `${f.decl} ${f.name};`).join(' ')} ${e.name}(${e.ctor.params.map((p) => p.name).join(', ')}) ... }`);
      continue;
    }
    out.push(`class ${e.name} extends QbNode {`);
    for (const f of fields) out.push(`  public ${f.decl} ${f.name}${f.isRefs ? ' = new ArrayList<>()' : ''};`);
    // constructors: one per prefix of the parameter list (defaults fill the rest)
    const ps = e.ctor.params.map((p) => {
      const f = fields.find((x) => x.name === p.name);
      const m = f ? { decl: f.decl } : T.J(p.type, cap(p.name));
      return { p, decl: m.decl };
    });
    let minArgs = ps.findIndex((x) => x.p.default !== undefined || x.p.optional);
    if (minArgs < 0) minArgs = ps.length;
    for (let n = minArgs; n <= ps.length; n++) {
      const given = ps.slice(0, n);
      out.push(`  public ${e.name}(${given.map((x) => `${x.decl} ${x.p.name}`).join(', ')}) {`);
      for (const x of ps) {
        if (!fields.some((f) => f.name === x.p.name)) continue;
        const i = ps.indexOf(x);
        const val = i < n ? x.p.name : /^List</.test(x.decl) ? 'new ArrayList<>()' : javaDefault(x.p, { decl: x.decl });
        out.push(`    this.${x.p.name} = ${val};`);
      }
      out.push('  }');
    }
    if (minArgs > 0) out.push(`  public ${e.name}() {}`);
    out.push(`  @Override public String toString() { return "${e.name}(" + ${fields[0] ? `${fields[0].name}` : '""'} + ")"; }`);
    out.push('}');
  }
  // make sure every struct used anywhere is declared
  for (const e of userExports(spec)) {
    try {
      if (e.kind === 'function') {
        T.J(e.ret, cap(e.name) + 'Result');
        e.params.forEach((p) => T.J(p.type, cap(p.name)));
      } else if (e.kind === 'class') {
        e.ctor.params.forEach((p) => T.J(p.type, cap(p.name)));
        e.methods.forEach((m) => {
          if (m.ret?.t !== 'this') T.J(m.ret, cap(m.name) + 'Result');
          m.params.forEach((p) => T.J(p.type, cap(p.name)));
        });
        (e.fields ?? []).forEach((f) => T.J(f.type, cap(f.name)));
      }
    } catch {}
  }
  for (const [name, fm] of T.structs) {
    if (forStarter) {
      out.push(`class ${name} { ${fm.map((f) => `${f.m.decl} ${f.name};`).join(' ')} ${name}(${fm.map((f) => f.name).join(', ')}) ... }`);
      continue;
    }
    out.push(`class ${name} {`);
    for (const f of fm) out.push(`  public ${f.m.decl} ${f.name};`);
    out.push(`  public ${name}() {}`);
    out.push(`  public ${name}(${fm.map((f) => `${f.m.decl} ${f.name}`).join(', ')}) { ${fm.map((f) => `this.${f.name} = ${f.name};`).join(' ')} }`);
    out.push(`  @Override public boolean equals(Object o) { if (!(o instanceof ${name})) return false; ${name} x = (${name}) o; return ${fm.map((f) => `java.util.Objects.deepEquals(${f.name}, x.${f.name})`).join(' && ') || 'true'}; }`);
    out.push(`  @Override public int hashCode() { return java.util.Arrays.deepHashCode(new Object[] { ${fm.map((f) => f.name).join(', ')} }); }`);
    out.push(`  @Override public String toString() { return "${name}{" + ${fm.map((f) => `"${f.name}=" + java.util.Arrays.deepToString(new Object[] { ${f.name} })`).join(' + ", " + ') || '""'} + "}"; }`);
    out.push('}');
  }
  return out.join('\n');
}

// ── glue ────────────────────────────────────────────────────────────────────
function argExpr(T, p, i, hint) {
  const m = T.J(p.type, hint);
  const dflt = javaDefault(p, m);
  // a parameter that defaults to Infinity in TypeScript: Infinity means "no limit"
  if (/Infinity/.test(p.default ?? '') && (m.key === 'int' || m.key === 'long')) return { m, code: `Qb.has(a, ${i}) ? Qb.to${m.key === 'int' ? 'Int' : 'Long'}Inf(a.get(${i})) : ${dflt}` };
  return { m, code: `Qb.has(a, ${i}) ? d_${m.key}(a.get(${i})) : ${dflt}` };
}

function callBlock(T, spec, target, params, ret, retHint, lines, indent, mutates = true) {
  const ps = params.map((p, i) => ({ p, ...argExpr(T, p, i, cap(p.name)) }));
  ps.forEach(({ m, code }, i) => lines.push(`${indent}${m.decl} p${i} = ${code};`));
  lines.push(`${indent}Qb.deep = ${mutates ? 'true' : 'false'};`);
  const call = `${target}(${ps.map((_, i) => `p${i}`).join(', ')})`;
  const r = ret?.t === 'this' ? null : resolveT(ret, spec);
  const isVoid = !r || r.t === 'void' || r.t === 'undefined';
  const rm = isVoid ? null : T.J(ret, retHint);
  if (isVoid) {
    lines.push(`${indent}Qb.begin(); try { ${call}; } finally { Qb.end(); }`);
  } else {
    lines.push(`${indent}${rm.decl} r; Qb.begin(); try { r = ${call}; } finally { Qb.end(); }`);
  }
  ps.forEach(({ m }, i) => {
    if (!mutates) return; // the recorder saw this call leave its arguments alone
    if (m.decl.endsWith('[]') || /^List</.test(m.decl)) lines.push(`${indent}sync[${i}] = e_${m.key}(p${i});`);
    else if (/^(node_|opt_node_)/.test(m.key)) lines.push(`${indent}e_${m.key}(p${i}); // walk nodes it may have changed`);
  });
  if (ret?.t === 'this') lines.push(`${indent}return Qb.handleVal(self, self.getClass().getSimpleName());`);
  else lines.push(isVoid ? `${indent}return null;` : `${indent}return e_${rm.key}(r);`);
}

export function glueJava(spec) {
  const T = new JavaTypes(spec);
  const types = typesJava(spec, T);
  const un = spec.languages?.java?.unsupported ?? {};
  const L = [];
  const all = spec.exports.filter((e) => e.user);
  L.push('import java.util.*;', '', 'final class QbGlue implements Qb.Glue {');
  // call
  L.push('  public Object call(String name, List<Object> a, Object[] sync) throws Throwable {', '    switch (name) {');
  for (const e of all.filter((x) => x.kind === 'function')) {
    L.push(`      case "${e.name}": {`);
    if (un[e.name]) L.push(`        throw new JsError("Error", ${JSON.stringify(`${e.name} isn't available in Java yet: ${un[e.name]}`)});`);
    else callBlock(T, spec, 'new Solution().' + javaName(e.name), e.params, e.ret, cap(e.name) + 'Result', L, '        ', e.mutates !== false);
    L.push('      }');
  }
  L.push('    }', '    throw new JsError("Error", "Solution has no method " + name);', '  }');
  // construct
  L.push('  public Object construct(String cls, List<Object> a, Object[] sync) throws Throwable {', '    switch (cls) {');
  for (const e of all.filter((x) => x.kind === 'class')) {
    L.push(`      case "${e.name}": {`);
    if (un[e.name]) L.push(`        throw new JsError("Error", ${JSON.stringify(`${e.name} isn't available in Java yet: ${un[e.name]}`)});`);
    else {
      const ps = e.ctor.params.map((p, i) => ({ p, ...argExpr(T, p, i, cap(p.name)) }));
      ps.forEach(({ m, code }, i) => L.push(`        ${m.decl} p${i} = ${code};`));
      L.push(`        ${e.name} o; Qb.begin(); try { o = new ${e.name}(${ps.map((_, i) => `p${i}`).join(', ')}); } finally { Qb.end(); }`);
      L.push(`        return Qb.handleVal(o, "${e.name}");`);
    }
    L.push('      }');
  }
  L.push('    }', '    throw new JsError("Error", "no class " + cls);', '  }');
  // method
  L.push('  public Object method(Object self, String name, List<Object> a, Object[] sync) throws Throwable {');
  for (const e of all.filter((x) => x.kind === 'class' && !un[x.name])) {
    L.push(`    if (self instanceof ${e.name}) {`, `      ${e.name} o = (${e.name}) self;`, '      switch (name) {');
    for (const m of e.methods.filter((x) => !x.static && !x.getter)) {
      L.push(`        case "${m.name}": {`);
      callBlock(T, spec, `o.${javaName(m.name)}`, m.params, m.ret, cap(m.name) + 'Result', L, '          ', m.mutates !== false);
      L.push('        }');
    }
    L.push('      }', '    }');
  }
  L.push('    throw new JsError("Error", "no method " + name);', '  }');
  // static
  L.push('  public Object callStatic(String cls, String name, List<Object> a, Object[] sync) throws Throwable {');
  for (const e of all.filter((x) => x.kind === 'class' && !un[x.name])) {
    for (const m of e.methods.filter((x) => x.static)) {
      L.push(`    if (cls.equals("${e.name}") && name.equals("${m.name}")) {`);
      callBlock(T, spec, `${e.name}.${javaName(m.name)}`, m.params, m.ret, cap(m.name) + 'Result', L, '      ', m.mutates !== false);
      L.push('    }');
    }
  }
  L.push('    throw new JsError("Error", "no static method " + cls + "." + name);', '  }');
  // get
  L.push('  public Object get(Object self, String name) throws Throwable {');
  for (const e of all.filter((x) => x.kind === 'class' && !un[x.name])) {
    L.push(`    if (self instanceof ${e.name}) {`, `      ${e.name} o = (${e.name}) self;`, '      switch (name) {');
    for (const m of e.methods.filter((x) => x.getter)) {
      const rm = T.J(m.ret, cap(m.name) + 'Result');
      L.push(`        case "${m.name}": { ${rm.decl} r; Qb.begin(); try { r = o.${javaName(m.name)}(); } finally { Qb.end(); } return e_${rm.key}(r); }`);
    }
    for (const f of (e.fields ?? []).filter((f) => !e.methods.some((m) => m.name === f.name))) {
      const fm = T.J(f.type, cap(f.name));
      L.push(`        case "${f.name}": return e_${fm.key}(o.${javaName(f.name)});`);
    }
    L.push('      }', '    }');
  }
  L.push('    throw new JsError("Error", "no property " + name);', '  }');
  // nodes
  const nodes = spec.exports.filter((e) => e.kind === 'class' && e.role === 'node');
  L.push('  public String nodeClass(Object o) {');
  for (const n of nodes) L.push(`    if (o instanceof ${n.name}) return "${n.name}";`);
  L.push('    return null;', '  }');
  L.push('  public Object newNode(String cls) {');
  for (const n of nodes) L.push(`    if (cls.equals("${n.name}")) return new ${n.name}();`);
  L.push('    throw new JsError("Error", "no node class " + cls);', '  }');
  const kindOf = (f) => {
    let r = resolveT(f.type, spec);
    if (r?.t === 'nullable') r = resolveT(r.of, spec);
    if (r?.t === 'ref' && T.nodes.has(r.name)) return { kind: 'ref', cls: r.name };
    if (r?.t === 'array') {
      let el = resolveT(r.of, spec);
      if (el?.t === 'nullable') el = resolveT(el.of, spec);
      if (el?.t === 'ref' && T.nodes.has(el.name)) return { kind: 'refs', cls: el.name };
    }
    return { kind: 'val' };
  };
  L.push('  public List<String> nodeFields(String cls) {');
  for (const n of nodes) L.push(`    if (cls.equals("${n.name}")) return F_${n.name};`);
  L.push('    return Collections.emptyList();', '  }');
  for (const n of nodes) L.push(`  static final List<String> F_${n.name} = Arrays.asList(${n.fields.map((f) => JSON.stringify(f.name)).join(', ')});`);
  L.push('  public List<Object> nodeRow(Object o) {');
  for (const n of nodes) {
    L.push(`    if (o instanceof ${n.name}) {`, `      ${n.name} x = (${n.name}) o;`, `      ArrayList<Object> r = new ArrayList<>(${n.fields.length});`);
    for (const f of n.fields) {
      const k = kindOf(f);
      if (k.kind === 'ref') L.push(`      r.add(Qb.nodeRef(x.${f.name}));`);
      else if (k.kind === 'refs') L.push(`      if (x.${f.name} == null) r.add(null); else { ArrayList<Object> l = new ArrayList<>(); for (Object c : x.${f.name}) l.add(Qb.nodeRef(c)); r.add(l); }`);
      else L.push(`      r.add(Qb.normalize(e_${T.J(f.type, cap(f.name)).key}(x.${f.name})));`);
    }
    L.push('      return r;', '    }');
  }
  L.push('    return new ArrayList<>();', '  }');
  L.push('  @SuppressWarnings("unchecked")', '  public void setNodeRow(Object o, List<Object> row) {');
  for (const n of nodes) {
    L.push(`    if (o instanceof ${n.name}) {`, `      ${n.name} x = (${n.name}) o;`);
    n.fields.forEach((f, i) => {
      const k = kindOf(f);
      if (k.kind === 'ref') L.push(`      x.${f.name} = (${k.cls}) Qb.nodeOf(row.get(${i}));`);
      else if (k.kind === 'refs') L.push(`      if (row.get(${i}) == null) x.${f.name} = null; else { ArrayList<${k.cls}> l = new ArrayList<>(); for (Object c : (List<Object>) row.get(${i})) l.add((${k.cls}) Qb.nodeOf(c)); x.${f.name} = l; }`);
      else L.push(`      x.${f.name} = d_${T.J(f.type, cap(f.name)).key}(row.get(${i}));`);
    });
    L.push('      return;', '    }');
  }
  L.push('  }');
  L.push('  public String handleClass(Object o) {');
  for (const e of all.filter((x) => x.kind === 'class' && !un[x.name])) L.push(`    if (o instanceof ${e.name}) return "${e.name}";`);
  L.push('    return null;', '  }');
  // converters
  for (const c of T.convs.values()) if (c.code) L.push(c.code);
  L.push('}');
  return { types: 'import java.util.*;\n\n' + types + '\n', glue: L.join('\n') + '\n' };
}

// ── build ───────────────────────────────────────────────────────────────────
function runtimeClasses(runtimeDir) {
  // Precompiled in the image (see Dockerfile); compiled on demand elsewhere.
  const dir = join(runtimeDir, 'java/classes');
  if (existsSync(join(dir, 'Qb.class'))) return dir;
  const alt = join(process.env.TMPDIR ?? '/tmp', 'qb-java-runtime');
  if (!existsSync(join(alt, 'Qb.class'))) {
    mkdirSync(alt, { recursive: true });
    const r = spawnSync('javac', ['-encoding', 'UTF-8', '-d', alt, join(runtimeDir, 'java/Qb.java')], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error('bridge: could not compile the Java runtime\n' + r.stderr);
  }
  return alt;
}

function friendlyJavacErrors(stderr, spec) {
  const lines = stderr.split('\n');
  const userErr = [];
  const glueErr = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^(?:.*\/)?([A-Za-z0-9_]+\.java):(\d+): error: (.*)$/.exec(lines[i]);
    if (!m) continue;
    const block = [`${m[1]}:${m[2]}: ${m[3]}`];
    for (let j = i + 1; j < lines.length && j <= i + 3 && !/^(?:.*\/)?[A-Za-z0-9_]+\.java:\d+:/.test(lines[j]); j++) block.push(lines[j]);
    (m[1].startsWith('Qb') ? glueErr : userErr).push(block.join('\n'));
  }
  if (userErr.length) return `Java couldn't compile your code:\n${userErr.slice(0, 8).join('\n')}`;
  if (glueErr.length) {
    const sigs = [];
    const T = new JavaTypes(spec);
    for (const e of userExports(spec)) {
      try {
        if (e.kind === 'function') sigs.push(`  Solution: public ${T.J(e.ret, cap(e.name) + 'Result').decl} ${e.name}(${e.params.map((p) => `${T.J(p.type, cap(p.name)).decl} ${p.name}`).join(', ')})`);
        else sigs.push(`  class ${e.name}: ${e.methods.map((m) => `${m.name}(${m.params.map((p) => T.J(p.type, cap(p.name)).decl).join(', ')})`).join(', ')}`);
      } catch {}
    }
    const detail = glueErr[0].split('\n')[0].replace(/^Qb\w+\.java:\d+: /, '');
    return `Your code compiles, but the tests can't call it (${detail}). Keep these names and signatures:\n${sigs.join('\n')}`;
  }
  return `Java couldn't compile your code:\n${stderr.trim().slice(0, 3000)}`;
}

export function build({ spec, dir, runtimeDir }) {
  let gen;
  try {
    gen = glueJava(spec);
  } catch (e) {
    return { ok: false, error: `bridge: Java glue failed: ${e.message}` };
  }
  writeFileSync(join(dir, 'QbTypes.java'), gen.types);
  writeFileSync(join(dir, 'QbGlue.java'), gen.glue);
  let cp;
  try {
    cp = runtimeClasses(runtimeDir);
  } catch (e) {
    return { ok: false, error: e.message };
  }
  const out = join(dir, 'classes');
  mkdirSync(out, { recursive: true });
  const srcs = readdirSync(dir).filter((f) => f.endsWith('.java')).map((f) => join(dir, f));
  const r = spawnSync('javac', ['-encoding', 'UTF-8', '-nowarn', '-Xlint:none', '-J-XX:+UseSerialGC', '-J-XX:TieredStopAtLevel=1', '-J-Xshare:auto', '-cp', cp, '-d', out, ...srcs], { encoding: 'utf8', timeout: 60_000 });
  if (r.status !== 0) return { ok: false, error: friendlyJavacErrors(r.stderr || r.stdout || '', spec) };
  return { ok: true, cmd: ['java', '-XX:+UseSerialGC', '-Xss1g', '-Xmx512m', '-XX:TieredStopAtLevel=4', '-Xshare:auto', '-cp', `${out}:${cp}`, 'Qb'] };
}
