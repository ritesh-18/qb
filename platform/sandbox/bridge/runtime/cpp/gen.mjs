// C++ code generation for the language bridge: starter solution.cpp, and qb_main.cpp
// (provided types + the learner's solution.cpp + typed glue), compiled with a precompiled header.
import { writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

export function resolveT(t, spec) {
  let g = 0;
  while (t?.t === 'ref' && spec.types[t.name]?.kind === 'alias' && g++ < 20) t = spec.types[t.name].type;
  return t;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const PRIM = { int: 'int', long: 'long long', double: 'double', bool: 'bool' };

class CppTypes {
  constructor(spec) {
    this.spec = spec;
    this.nodes = new Map(spec.exports.filter((e) => e.kind === 'class' && e.role === 'node').map((e) => [e.name, e]));
    this.userClasses = new Set(spec.exports.filter((e) => e.kind === 'class' && e.role !== 'node' && e.user).map((e) => e.name));
    this.structs = new Map();
    this.convs = new Map();
  }

  /** -> {decl, key, ref (pass by reference), hashable} */
  C(t, hint = 'Value') {
    const spec = this.spec;
    t = resolveT(t, spec);
    if (!t) throw new Error('missing type');
    switch (t.t) {
      case 'int':
        return this.reg('int', 'int', 'qb::toInt(v)', 'json(x)', { hashable: true });
      case 'long':
        return this.reg('long', 'long long', 'qb::toLong(v)', 'json(x)', { hashable: true });
      case 'double':
        return this.reg('double', 'double', 'qb::num(v)', 'qb::encNum(x)', {});
      case 'bool':
        return this.reg('bool', 'bool', 'qb::toBool(v)', 'json(bool(x))', { hashable: true });
      case 'string':
      case 'literal':
        return this.reg('str', 'string', 'v.get<string>()', 'json(x)', { ref: true, hashable: true });
      case 'void':
      case 'undefined':
        return { decl: 'void', key: 'void' };
      case 'nullable': {
        const of = resolveT(t.of, spec);
        const inner = this.C(of, hint);
        if (inner.ptr) return inner; // pointers are already nullable
        return this.reg(`opt_${inner.key}`, `optional<${inner.decl}>`, `v.is_null() || qb::isUndef(v) ? optional<${inner.decl}>() : optional<${inner.decl}>(qbg::d_${inner.key}(v))`, `x ? qbg::e_${inner.key}(*x) : json(nullptr)`, { ref: true });
      }
      case 'array':
        return this.vec(this.C(t.of, hint));
      case 'tuple': {
        const items = t.items.map((x) => resolveT(x, spec));
        const same = items.every((x) => JSON.stringify(x) === JSON.stringify(items[0]));
        if (same) return this.vec(this.C(items[0], hint));
        const base = items.map((x) => (x.t === 'nullable' ? resolveT(x.of, spec) : x));
        if (base.every((x) => PRIM[x.t] && x.t !== 'bool')) {
          const widest = base.some((x) => x.t === 'double') ? 'double' : base.some((x) => x.t === 'long') ? 'long' : 'int';
          return this.vec(this.C(items.some((x) => x.t === 'nullable') ? { t: 'nullable', of: { t: widest } } : { t: widest }));
        }
        return this.reg('json', 'json', 'v', 'x', { ref: true });
      }
      case 'ref': {
        if (this.nodes.has(t.name)) return this.reg(`node_${t.name}`, `${t.name}*`, `qb::nodeOf<${t.name}>(v)`, `qb::nodeVal("${t.name}", x)`, { ptr: true });
        if (this.userClasses.has(t.name)) return this.reg(`h_${t.name}`, `${t.name}*`, `qb::handleOf<${t.name}>(v)`, `qb::handleVal("${t.name}", x)`, { ptr: true });
        const d = spec.types[t.name];
        if (d?.kind === 'struct') return this.struct(t.name, d.fields);
        throw new Error(`unsupported type ${t.name}`);
      }
      case 'obj':
        return this.struct(hint, t.fields);
      case 'map': {
        const k = this.C(t.k, hint + 'Key');
        const v = this.C(t.v, hint + 'Val');
        const decl = `${k.hashable ? 'unordered_map' : 'map'}<${k.decl}, ${v.decl}>`;
        return this.reg(
          `map_${k.key}_${v.key}`,
          decl,
          `[&] { ${decl} r; json tmp; for (auto& kv : qb::mapEntries(v, tmp)) r.emplace(qbg::d_${k.key}(kv[0]), qbg::d_${v.key}(kv[1])); return r; }()`,
          `[&] { json l = json::array(); for (auto& [kk, vv] : x) l.push_back(json::array({qbg::e_${k.key}(kk), qbg::e_${v.key}(vv)})); return json{{"$map", l}}; }()`,
          { ref: true },
        );
      }
      case 'record': {
        const v = this.C(t.v, hint + 'Val');
        const decl = `unordered_map<string, ${v.decl}>`;
        return this.reg(
          `rec_${v.key}`,
          decl,
          `[&] { ${decl} r; json tmp; for (auto& kv : qb::mapEntries(v, tmp)) r.emplace(kv[0].is_string() ? kv[0].get<string>() : kv[0].dump(), qbg::d_${v.key}(kv[1])); return r; }()`,
          `[&] { json o = json::object(); for (auto& [kk, vv] : x) o[kk] = qbg::e_${v.key}(vv); return o; }()`,
          { ref: true },
        );
      }
      case 'set': {
        const e = this.C(t.of, hint);
        const decl = `${e.hashable ? 'unordered_set' : 'set'}<${e.decl}>`;
        return this.reg(
          `set_${e.key}`,
          decl,
          `[&] { ${decl} r; for (auto& x : qb::setItems(v)) r.insert(qbg::d_${e.key}(x)); return r; }()`,
          `[&] { json l = json::array(); for (auto& e : x) l.push_back(qbg::e_${e.key}(e)); return json{{"$set", l}}; }()`,
          { ref: true },
        );
      }
      default:
        throw new Error(`unsupported type ${t.t}`);
    }
  }

  vec(el) {
    const key = `vec_${el.key}`;
    if (this.convs.has(key)) return this.convs.get(key);
    const decl = `vector<${el.decl}>`;
    return this.reg(
      key,
      decl,
      `[&] { ${decl} r; if (v.is_null() || qb::isUndef(v)) return r; if (v.is_object() && v.contains("$a")) return *static_cast<${decl}*>(qb::arrays.at(v["$a"].get<long long>()).get()); if (v.is_object() && v.contains("$aset")) { auto p = std::make_shared<${decl}>(qbg::d_${key}(v["v"])); qb::arrays[v["$aset"].get<long long>()] = p; return *p; } r.reserve(v.size()); for (auto& e : v) r.push_back(qbg::d_${el.key}(e)); return r; }()`,
      `[&] { json r = json::array(); for (auto&& e : x) r.push_back(qbg::e_${el.key}(e)); return r; }()`,
      { ref: true },
    );
  }

  struct(name, fields) {
    name = /^[A-Z]/.test(name) ? name : cap(name);
    const key = `st_${name}`;
    if (this.convs.has(key)) return this.convs.get(key);
    const m = { decl: name, key, ref: true, code: '' };
    this.convs.set(key, m);
    const fm = fields.map((f) => ({ name: f.name, m: this.C(f.optional && resolveT(f.type, this.spec)?.t !== 'nullable' ? { t: 'nullable', of: f.type } : f.type, name + cap(f.name)) }));
    this.structs.set(name, fm);
    m.code = [
      `static ${name} d_${key}(const json& v) {`,
      `  ${name} o{};`,
      `  if (v.is_null() || qb::isUndef(v)) return o;`,
      ...fm.map((f) => `  o.${f.name} = d_${f.m.key}(v.contains("${f.name}") ? v["${f.name}"] : json(nullptr));`),
      '  return o;',
      '}',
      `static json e_${key}(const ${name}& x) {`,
      '  json o = json::object();',
      ...fm.map((f) => `  o["${f.name}"] = e_${f.m.key}(x.${f.name});`),
      '  return o;',
      '}',
    ].join('\n');
    return m;
  }

  reg(key, decl, dec, enc, extra = {}) {
    if (this.convs.has(key)) return this.convs.get(key);
    const arg = extra.ref ? `const ${decl}& x` : `${decl} x`;
    const m = { decl, key, ...extra, fwd: `static ${decl} d_${key}(const json& v);\nstatic json e_${key}(${arg});`, code: `static ${decl} d_${key}(const json& v) { return ${dec}; }\nstatic json e_${key}(${arg}) { return ${enc}; }` };
    this.convs.set(key, m);
    return m;
  }
}

const CPP_KEYWORDS = new Set('alignas alignof and and_eq asm auto bitand bitor bool break case catch char class compl concept const consteval constexpr constinit const_cast continue co_await co_return co_yield decltype default delete do double dynamic_cast else enum explicit export extern false float for friend goto if inline int long mutable namespace new noexcept not not_eq nullptr operator or or_eq private protected public register reinterpret_cast requires return short signed sizeof static static_assert static_cast struct switch template this thread_local throw true try typedef typeid typename union unsigned using virtual void volatile wchar_t while xor xor_eq'.split(' '));
/** A TypeScript name that is a C++ keyword gets a trailing underscore (union -> union_). */
export const cppName = (n) => (CPP_KEYWORDS.has(n) ? `${n}_` : n);

function cppDefault(p, m) {
  if (m.decl.endsWith('*')) return 'nullptr';
  const zero = { int: '0', 'long long': '0LL', double: '0.0', bool: 'false', string: 'string()' };
  const d = p.default?.trim();
  if (d !== undefined) {
    if (d === 'null' || d === 'undefined') return zero[m.decl] ?? `${m.decl}{}`;
    if (d === 'true' || d === 'false') return d;
    if (/^-?[\d_]+$/.test(d)) return d.replace(/_/g, '') + (m.decl === 'long long' ? 'LL' : '');
    if (/^-?[\d_.]+(e-?\d+)?$/i.test(d)) return d.replace(/_/g, '');
    if (/^(['"]).*\1$/.test(d)) return `string(${JSON.stringify(d.slice(1, -1))})`;
    if (d === 'Infinity') return m.decl === 'int' ? 'INT_MAX' : m.decl === 'long long' ? 'LLONG_MAX' : 'numeric_limits<double>::infinity()';
    if (d === '-Infinity') return m.decl === 'int' ? 'INT_MIN' : m.decl === 'long long' ? 'LLONG_MIN' : '-numeric_limits<double>::infinity()';
  }
  return zero[m.decl] ?? `${m.decl}{}`;
}

const paramDecl = (m) => (m.ptr || !m.ref ? m.decl : `${m.decl}&`);

function userExports(spec) {
  const un = spec.languages?.cpp?.unsupported ?? {};
  return spec.exports.filter((e) => e.user && !un[e.name]);
}

/** Provided node + struct types (part of qb_main.cpp; shown as a comment in the starter). */
function typesCpp(spec, T, forStarter = false) {
  // register every type used so structs are known
  for (const e of userExports(spec)) {
    try {
      if (e.kind === 'function') {
        T.C(e.ret, cap(e.name) + 'Result');
        e.params.forEach((p) => T.C(p.type, cap(p.name)));
      } else if (e.kind === 'class') {
        e.ctor.params.forEach((p) => T.C(p.type, cap(p.name)));
        e.methods.forEach((m) => {
          if (m.ret?.t !== 'this') T.C(m.ret, cap(m.name) + 'Result');
          m.params.forEach((p) => T.C(p.type, cap(p.name)));
        });
        (e.fields ?? []).forEach((f) => T.C(f.type, cap(f.name)));
      }
    } catch {}
  }
  const out = [];
  const nodes = spec.exports.filter((x) => x.kind === 'class' && x.role === 'node');
  for (const n of nodes) out.push(`struct ${n.name};`);
  for (const e of nodes) {
    const fields = e.fields.map((f) => {
      let r = resolveT(f.type, spec);
      let decl;
      if (r?.t === 'array') {
        let el = resolveT(r.of, spec);
        if (el?.t === 'nullable') el = resolveT(el.of, spec);
        if (el?.t === 'ref' && T.nodes.has(el.name)) decl = `vector<${el.name}*>`;
      }
      if (!decl) {
        if (r?.t === 'nullable') r = resolveT(r.of, spec);
        decl = r?.t === 'ref' && T.nodes.has(r.name) ? `${r.name}*` : T.C(f.type, cap(f.name)).decl;
      }
      return { name: f.name, decl };
    });
    const init = (f) => (f.decl.endsWith('*') ? 'nullptr' : /^(int|long long|double)$/.test(f.decl) ? '0' : f.decl === 'bool' ? 'false' : '{}');
    if (forStarter) {
      out.push(`struct ${e.name} { ${fields.map((f) => `${f.decl} ${f.name};`).join(' ')} ${e.name}(${e.ctor.params.map((p) => p.name).join(', ')}); };`);
      continue;
    }
    out.push(`struct ${e.name} {`);
    for (const f of fields) out.push(`  ${f.decl} ${f.name} = ${init(f)};`);
    out.push(`  ${e.name}() {}`);
    const ps = e.ctor.params.map((p) => ({ p, f: fields.find((x) => x.name === p.name) })).filter((x) => x.f);
    for (let n = 1; n <= ps.length; n++) {
      const given = ps.slice(0, n);
      out.push(`  ${n === 1 ? 'explicit ' : ''}${e.name}(${given.map((x) => `${x.f.decl} ${x.p.name}`).join(', ')}) : ${given.map((x) => `${x.p.name}(${x.p.name})`).join(', ')} {}`);
    }
    out.push('};');
  }
  for (const [name, fm] of T.structs) {
    if (forStarter) {
      out.push(`struct ${name} { ${fm.map((f) => `${f.m.decl} ${f.name};`).join(' ')} };`);
      continue;
    }
    out.push(`struct ${name} {`);
    for (const f of fm) out.push(`  ${f.m.decl} ${f.name}{};`);
    out.push(`  bool operator==(const ${name}&) const = default;`);
    out.push('};');
  }
  return out.join('\n');
}

// ── starter ─────────────────────────────────────────────────────────────────
function doc(text, indent) {
  if (!text) return [];
  return text.split('\n').map((l) => `${indent}// ${l}`.trimEnd());
}

export function starter(spec, docs = {}) {
  const T = new CppTypes(spec);
  const lines = [];
  const lang = spec.languages.cpp;
  lines.push('// Write your solution here. The tests call these methods; keep the class names and method signatures.');
  lines.push('// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)');
  lines.push('// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.');
  lines.push('// TypeError and SyntaxError exception types are provided too, for tests that expect those.');
  const provided = typesCpp(spec, T, true).trim();
  if (provided) {
    lines.push('//');
    lines.push('// Provided for you (already defined; do not redefine):');
    for (const l of provided.split('\n')) if (!/^struct \w+;$/.test(l)) lines.push(`//   ${l}`);
  }
  if (lang?.note) {
    lines.push('//');
    lines.push(`// Note: ${lang.note}`);
  }
  lines.push('');
  const fns = userExports(spec).filter((e) => e.kind === 'function');
  if (fns.length) {
    lines.push('class Solution {', 'public:');
    fns.forEach((e, i) => {
      if (i) lines.push('');
      const lv = spec.levels?.[e.name]?.join(', ');
      lines.push(...doc([lv ? `${lv}.` : '', docs[e.name] ?? ''].filter(Boolean).join(' '), '    '));
      const ret = T.C(e.ret, cap(e.name) + 'Result').decl;
      lines.push(`    ${ret} ${cppName(e.name)}(${e.params.map((p) => `${paramDecl(T.C(p.type, cap(p.name)))} ${cppName(p.name)}`).join(', ')}) {`);
      lines.push('        throw logic_error("TODO");');
      lines.push('    }');
    });
    lines.push('};');
  }
  for (const e of userExports(spec).filter((x) => x.kind === 'class')) {
    lines.push('');
    const lv = spec.levels?.[e.name]?.join(', ');
    lines.push(...doc([lv ? `${lv}.` : '', docs[e.name] ?? ''].filter(Boolean).join(' '), ''));
    lines.push(`class ${e.name} {`, 'public:');
    for (const f of e.fields ?? []) {
      if (e.methods.some((m) => m.name === f.name)) continue;
      lines.push(`    ${T.C(f.type, cap(f.name)).decl} ${cppName(f.name)}{}; // the tests read this field`);
    }
    lines.push(`    ${e.name}(${e.ctor.params.map((p) => `${paramDecl(T.C(p.type, cap(p.name)))} ${cppName(p.name)}`).join(', ')}) {`);
    lines.push('    }');
    for (const m of e.methods) {
      lines.push('');
      const d = docs[`${e.name}.${m.name}`];
      if (d) lines.push(...doc(d, '    '));
      const ret = m.ret?.t === 'this' ? `${e.name}&` : T.C(m.ret, cap(m.name) + 'Result').decl;
      lines.push(`    ${m.static ? 'static ' : ''}${ret} ${cppName(m.name)}(${m.params.map((p) => `${paramDecl(T.C(p.type, cap(p.name)))} ${cppName(p.name)}`).join(', ')}) {${m.getter ? ' // a getter in TypeScript' : ''}`);
      lines.push(m.ret?.t === 'this' ? '        return *this;' : '        throw logic_error("TODO");');
      lines.push('    }');
    }
    lines.push('};');
  }
  return lines.join('\n') + '\n';
}

// ── glue ────────────────────────────────────────────────────────────────────
function callBlock(T, spec, target, params, ret, retHint, L, ind, mutates = true) {
  const ps = params.map((p, i) => {
    const m = T.C(p.type, cap(p.name));
    // a parameter that defaults to Infinity in TypeScript: Infinity means "no limit"
    const dec = /Infinity/.test(p.default ?? '') && (m.key === 'int' || m.key === 'long') ? `qb::to${m.key === 'int' ? 'Int' : 'Long'}Inf(a[${i}])` : `qbg::d_${m.key}(a[${i}])`;
    return { m, p, code: `qb::has(a, ${i}) ? ${dec} : ${cppDefault(p, m)}` };
  });
  ps.forEach(({ m, code, p }, i) => {
    if (m.decl.startsWith('vector<')) {
      L.push(`${ind}std::unique_ptr<${m.decl}> h${i};`);
      L.push(`${ind}${m.decl}& p${i} = qb::argRef<${m.decl}>(a, ${i}, h${i}, [](const json& v) { return qbg::d_${m.key}(v); }, ${cppDefault(p, m)});`);
    } else L.push(`${ind}${m.decl} p${i} = ${code};`);
  });
  L.push(`${ind}qb::deep = ${mutates ? 'true' : 'false'};`);
  const args = ps.map((_, i) => `p${i}`).join(', ');
  const r = ret?.t === 'this' ? null : resolveT(ret, spec);
  const isVoid = ret?.t === 'this' || !r || r.t === 'void' || r.t === 'undefined';
  const m = /^(s|o)(\.|->)(.*)$/.exec(target);
  const body = (call, ind2) => {
    const out = [];
    if (isVoid) out.push(`${ind2}{ qb::Timer qt; ${call}; }`);
    else out.push(`${ind2}auto r = [&]() -> decltype(auto) { qb::Timer qt; return ${call}; }();`);
    ps.forEach(({ m: pm }, i) => {
      if (!mutates) return; // the recorder saw this call leave its arguments alone
      if (pm.decl.startsWith('vector<')) out.push(`${ind2}sync[${i}] = qbg::e_${pm.key}(p${i});`);
      else if (pm.ptr && /^node_/.test(pm.key)) out.push(`${ind2}qbg::e_${pm.key}(p${i}); // walk nodes it may have changed`);
    });
    if (ret?.t === 'this') out.push(`${ind2}return qb::handleVal(cls, self);`);
    else if (isVoid) out.push(`${ind2}return nullptr;`);
    else out.push(`${ind2}return qbg::e_${T.C(ret, retHint).key}(r);`);
    return out;
  };
  if (!m) {
    L.push(...body(`${target}(${args})`, ind));
    return;
  }
  // C++20, inside a generic lambda so a method that isn't written yet (or has another signature) is a clear
  // runtime error for that call instead of a compile error for the whole file
  const call = `qbs${m[2]}${m[3]}(${args})`;
  L.push(`${ind}return [&](auto& qbs) -> json {`);
  L.push(`${ind}  if constexpr (!requires { ${call}; }) {`);
  L.push(`${ind}    throw qb::JsError("Error", ${JSON.stringify(`${m[3]} is missing or has a different signature in your solution.cpp`)});`);
  L.push(`${ind}  } else {`);
  L.push(...body(call, ind + '    '));
  L.push(`${ind}  }`);
  L.push(`${ind}}(${m[1]});`);
}

export function mainCpp(spec) {
  const T = new CppTypes(spec);
  const types = typesCpp(spec, T);
  const un = spec.languages?.cpp?.unsupported ?? {};
  const all = spec.exports.filter((e) => e.user);
  const L = [];
  L.push('using namespace std;', 'using qb::json;', '', '// ── provided types ──', types, '');
  L.push('#line 1 "solution.cpp"', '#include "solution.cpp"', '#line 1 "qb_glue.cpp"', '');
  // converters (forward declarations first: they call each other)
  const convs = () => [...T.convs.values()];
  // make sure all types are registered before printing converters
  const body = [];
  body.push('json qb::dispatchCall(const string& name, const json& a, vector<json>& sync) {');
  for (const e of all.filter((x) => x.kind === 'function')) {
    body.push(`  if (name == "${e.name}") {`);
    if (un[e.name]) body.push(`    throw qb::JsError("Error", ${JSON.stringify(`${e.name} isn't available in C++ yet: ${un[e.name]}`)});`);
    else {
      body.push('    Solution s;');
      callBlock(T, spec, `s.${cppName(e.name)}`, e.params, e.ret, cap(e.name) + 'Result', body, '    ', e.mutates !== false);
    }
    body.push('  }');
  }
  body.push('  throw qb::JsError("Error", "Solution has no method " + name);', '}');
  body.push('json qb::dispatchNew(const string& cls, const json& a, vector<json>& sync) {');
  for (const e of all.filter((x) => x.kind === 'class')) {
    body.push(`  if (cls == "${e.name}") {`);
    if (un[e.name]) body.push(`    throw qb::JsError("Error", ${JSON.stringify(`${e.name} isn't available in C++ yet: ${un[e.name]}`)});`);
    else {
      const ps = e.ctor.params.map((p, i) => {
        const m = T.C(p.type, cap(p.name));
        return { m, code: `qb::has(a, ${i}) ? qbg::d_${m.key}(a[${i}]) : ${cppDefault(p, m)}` };
      });
      ps.forEach(({ m, code }, i) => body.push(`    ${m.decl} p${i} = ${code};`));
      body.push(`    ${e.name}* o; { qb::Timer qt; o = new ${e.name}(${ps.map((_, i) => `p${i}`).join(', ')}); }`);
      body.push(`    return qb::handleVal("${e.name}", o);`);
    }
    body.push('  }');
  }
  body.push('  throw qb::JsError("Error", "no class " + cls);', '}');
  body.push('json qb::dispatchMethod(const string& cls, void* self, const string& name, const json& a, vector<json>& sync) {');
  for (const e of all.filter((x) => x.kind === 'class' && !un[x.name])) {
    body.push(`  if (cls == "${e.name}") {`, `    auto* o = static_cast<${e.name}*>(self);`);
    for (const m of e.methods.filter((x) => !x.static && !x.getter)) {
      body.push(`    if (name == "${m.name}") {`);
      callBlock(T, spec, `o->${cppName(m.name)}`, m.params, m.ret, cap(m.name) + 'Result', body, '      ', m.mutates !== false);
      body.push('    }');
    }
    body.push('  }');
  }
  body.push('  throw qb::JsError("Error", "no method " + name);', '}');
  body.push('json qb::dispatchStatic(const string& cls, const string& name, const json& a, vector<json>& sync) {');
  for (const e of all.filter((x) => x.kind === 'class' && !un[x.name])) {
    for (const m of e.methods.filter((x) => x.static)) {
      body.push(`  if (cls == "${e.name}" && name == "${m.name}") {`);
      callBlock(T, spec, `${e.name}::${cppName(m.name)}`, m.params, m.ret, cap(m.name) + 'Result', body, '    ', m.mutates !== false);
      body.push('  }');
    }
  }
  body.push('  throw qb::JsError("Error", "no static method " + cls + "." + name);', '}');
  body.push('json qb::dispatchGet(const string& cls, void* self, const string& name) {');
  for (const e of all.filter((x) => x.kind === 'class' && !un[x.name])) {
    body.push(`  if (cls == "${e.name}") {`, `    auto* o = static_cast<${e.name}*>(self);`);
    for (const m of e.methods.filter((x) => x.getter)) {
      const rm = T.C(m.ret, cap(m.name) + 'Result');
      body.push(`    if (name == "${m.name}") { auto r = [&]() -> decltype(auto) { qb::Timer qt; return o->${cppName(m.name)}(); }(); return qbg::e_${rm.key}(r); }`);
    }
    for (const f of (e.fields ?? []).filter((f) => !e.methods.some((m) => m.name === f.name))) {
      const fm = T.C(f.type, cap(f.name));
      body.push(`    if (name == "${f.name}") return qbg::e_${fm.key}(o->${cppName(f.name)});`);
    }
    body.push('  }');
  }
  body.push('  throw qb::JsError("Error", "no property " + name);', '}');
  // nodes
  const nodes = spec.exports.filter((e) => e.kind === 'class' && e.role === 'node');
  const kindOf = (f) => {
    let r = resolveT(f.type, spec);
    if (r?.t === 'nullable') r = resolveT(r.of, spec);
    if (r?.t === 'ref' && T.nodes.has(r.name)) return { kind: 'ref', cls: r.name };
    if (r?.t === 'array') {
      let el = resolveT(r.of, spec);
      if (el?.t === 'nullable') el = resolveT(el.of, spec);
      if (el?.t === 'ref' && T.nodes.has(el.name)) return { kind: 'refs', cls: el.name };
    }
    return { kind: 'val', m: T.C(f.type, cap(f.name)) };
  };
  body.push('const vector<string>& qb::nodeFields(const string& cls) {');
  for (const n of nodes) body.push(`  static const vector<string> F_${n.name} = {${n.fields.map((f) => JSON.stringify(f.name)).join(', ')}};`, `  if (cls == "${n.name}") return F_${n.name};`);
  body.push('  static const vector<string> none;', '  return none;', '}');
  body.push('void* qb::newNode(const string& cls) {');
  for (const n of nodes) body.push(`  if (cls == "${n.name}") return new ${n.name}();`);
  body.push('  throw qb::JsError("Error", "no node class " + cls);', '}');
  body.push('vector<json> qb::nodeRow(const string& cls, void* p) {');
  for (const n of nodes) {
    body.push(`  if (cls == "${n.name}") {`, `    auto* x = static_cast<${n.name}*>(p);`, `    vector<json> r;`, `    r.reserve(${n.fields.length});`);
    for (const f of n.fields) {
      const k = kindOf(f);
      if (k.kind === 'ref') body.push(`    r.push_back(qb::nodeRef("${k.cls}", x->${f.name}));`);
      else if (k.kind === 'refs') body.push(`    { json l = json::array(); for (auto* c : x->${f.name}) l.push_back(qb::nodeRef("${k.cls}", c)); r.push_back(l); }`);
      else body.push(`    r.push_back(qbg::e_${k.m.key}(x->${f.name}));`);
    }
    body.push('    return r;', '  }');
  }
  body.push('  return {};', '}');
  body.push('void qb::setNodeRow(const string& cls, void* p, const vector<json>& row) {');
  for (const n of nodes) {
    body.push(`  if (cls == "${n.name}") {`, `    auto* x = static_cast<${n.name}*>(p);`);
    n.fields.forEach((f, i) => {
      const k = kindOf(f);
      if (k.kind === 'ref') body.push(`    x->${f.name} = qb::nodeOf<${k.cls}>(row[${i}]);`);
      else if (k.kind === 'refs') body.push(`    x->${f.name}.clear(); if (row[${i}].is_array()) for (auto& c : row[${i}]) x->${f.name}.push_back(qb::nodeOf<${k.cls}>(c));`);
      else body.push(`    x->${f.name} = qbg::d_${k.m.key}(row[${i}]);`);
    });
    body.push('    return;', '  }');
  }
  body.push('}');
  L.push('namespace qbg {');
  for (const c of convs()) if (c.fwd) L.push(c.fwd);
  for (const c of convs()) if (!c.fwd && c.code) L.push(c.code.split('\n')[0].replace(/\{$/, ';').replace(/ \{ .*$/, ';'));
  for (const c of convs()) if (c.code) L.push(c.code);
  L.push('}  // namespace qbg', '');
  L.push(...body);
  L.push('', 'int main() { return qb::run(); }');
  return L.join('\n') + '\n';
}

// ── build ───────────────────────────────────────────────────────────────────
function friendlyErrors(stderr, spec) {
  const lines = stderr.split('\n');
  const user = [];
  let glue = null;
  for (let i = 0; i < lines.length; i++) {
    const m = /^(?:.*\/)?(solution\.cpp|qb_glue\.cpp|qb_main\.cpp):(\d+):(\d+): error: (.*)$/.exec(lines[i]);
    if (!m) continue;
    if (m[1] === 'solution.cpp') {
      const ctx = [`solution.cpp:${m[2]}:${m[3]}: ${m[4]}`];
      if (lines[i + 1] && /^\s*\d+\s*\|/.test(lines[i + 1])) ctx.push(lines[i + 1], lines[i + 2] ?? '');
      user.push(ctx.join('\n'));
    } else if (!glue) glue = m[4];
  }
  if (user.length) return `C++ couldn't compile your code:\n${user.slice(0, 8).join('\n')}`;
  if (glue) {
    const T = new CppTypes(spec);
    const sigs = [];
    for (const e of userExports(spec)) {
      try {
        if (e.kind === 'function') sigs.push(`  Solution: ${T.C(e.ret, cap(e.name) + 'Result').decl} ${e.name}(${e.params.map((p) => `${paramDecl(T.C(p.type, cap(p.name)))} ${p.name}`).join(', ')})`);
        else sigs.push(`  class ${e.name}: ${e.methods.map((m) => `${m.name}(${m.params.map((p) => paramDecl(T.C(p.type, cap(p.name)))).join(', ')})`).join(', ')}`);
      } catch {}
    }
    return `Your code compiles, but the tests can't call it (${glue}). Keep these names and signatures:\n${sigs.join('\n')}`;
  }
  return `C++ couldn't compile your code:\n${stderr.trim().slice(0, 3000)}`;
}

export function build({ spec, files, dir, runtimeDir }) {
  let src;
  try {
    src = mainCpp(spec);
  } catch (e) {
    return { ok: false, error: `bridge: C++ glue failed: ${e.message}` };
  }
  if (!Object.keys(files).some((f) => f === 'solution.cpp')) return { ok: false, error: 'Add your code in solution.cpp.' };
  writeFileSync(join(dir, 'qb_main.cpp'), src);
  const pch = join(runtimeDir, 'cpp/qb_pch.hpp');
  const lib = join(runtimeDir, 'cpp/libqb.a'); // the compiled-once runtime (built in the image)
  const flags = ['-std=gnu++20', '-O2', '-pipe', '-w', '-fno-diagnostics-color', '-fmax-errors=8'];
  const runtime = existsSync(lib) ? [lib] : [join(runtimeDir, 'cpp/qb_runtime.cpp')];
  const args = [...flags, '-include', existsSync(pch + '.gch') ? pch : join(runtimeDir, 'cpp/qb_runtime.hpp'), '-I', join(runtimeDir, 'cpp'), '-I', dir, '-o', join(dir, 'prog'), join(dir, 'qb_main.cpp'), ...runtime, '-lpthread'];
  const r = spawnSync('g++', args, { encoding: 'utf8', timeout: 90_000 });
  if (r.status !== 0) return { ok: false, error: r.error ? `C++ compiler failed: ${r.error.message}` : friendlyErrors(r.stderr || '', spec) };
  return { ok: true, cmd: [join(dir, 'prog')] };
}
