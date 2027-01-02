// Builds <question>/bridge.json from the TypeScript starter (src/index.ts), the recorded runtime kinds
// (tools/record.mjs output) and the tests (which exports each level uses).
//   node spec.mjs <track-dir> <record-dir> [filter]
// The spec is language-neutral: types use the grammar below, numbers already resolved to int/long/double.
//   {t:'int'|'long'|'double'|'bool'|'string'|'void'|'undefined'|'bigint'|'unknown'|'this'}
//   {t:'nullable', of, undef?}   {t:'array', of}   {t:'tuple', items}   {t:'ref', name}
//   {t:'map', k, v}   {t:'set', of}   {t:'record', v}   {t:'obj', fields:[{name,type,optional?}]}
//   {t:'fn', params, ret}   {t:'iter', of}   {t:'gen', of}   {t:'promise', of}
//   {t:'literal', values}   {t:'union', of}
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [trackArg, recArg, filter = ''] = process.argv.slice(2);
const track = resolve(trackArg);
const require = createRequire(join(track, 'package.json'));
const ts = require('typescript');
const K = ts.SyntaxKind;

const INT32 = 2 ** 31 - 1;

function numType(d) {
  if (d?.float || d?.nonfinite) return { t: 'double' };
  if (d?.long || (d?.max ?? 0) > INT32) return { t: 'long' };
  return { t: 'int' };
}

/** Converts a TS type node. `d` is the recorded runtime descriptor for this position (may be undefined). */
function conv(node, d, ctx) {
  if (!node) return { t: 'unknown' };
  switch (node.kind) {
    case K.NumberKeyword:
      return numType(d);
    case K.StringKeyword:
      return { t: 'string' };
    case K.BooleanKeyword:
      return { t: 'bool' };
    case K.VoidKeyword:
      return { t: 'void' };
    case K.UndefinedKeyword:
      return { t: 'undefined' };
    case K.BigIntKeyword:
      return { t: 'bigint' };
    case K.AnyKeyword:
    case K.UnknownKeyword:
    case K.ObjectKeyword:
      return fromRuntime(d);
    case K.NeverKeyword:
      return { t: 'void' };
    case K.ThisType:
      return { t: 'this' };
    case K.ParenthesizedType:
      return conv(node.type, d, ctx);
    case K.TypeOperator:
      return conv(node.type, d, ctx); // readonly T[]
    case K.ArrayType:
      return { t: 'array', of: conv(node.elementType, d?.arr, ctx) };
    case K.TupleType:
      return { t: 'tuple', items: node.elements.map((e) => conv(e.kind === K.NamedTupleMember ? e.type : e.kind === K.OptionalType ? e.type : e, d?.arr, ctx)) };
    case K.NamedTupleMember:
      return conv(node.type, d, ctx);
    case K.LiteralType: {
      const l = node.literal;
      if (l.kind === K.NullKeyword) return { t: 'null' };
      if (l.kind === K.StringLiteral) return { t: 'literal', values: [l.text] };
      if (l.kind === K.NumericLiteral) return { t: 'literal', values: [Number(l.text)] };
      if (l.kind === K.TrueKeyword || l.kind === K.FalseKeyword) return { t: 'bool' };
      return { t: 'unknown' };
    }
    case K.UnionType: {
      const parts = node.types.map((x) => conv(x, d, ctx));
      const hasNull = parts.some((p) => p.t === 'null');
      const hasUndef = parts.some((p) => p.t === 'undefined');
      const rest = parts.filter((p) => p.t !== 'null' && p.t !== 'undefined');
      let inner;
      if (rest.length === 0) inner = { t: 'void' };
      else if (rest.length === 1) inner = rest[0];
      else if (rest.every((p) => p.t === 'literal')) inner = { t: 'literal', values: rest.flatMap((p) => p.values) };
      else if (rest.every((p) => p.t === 'bool')) inner = { t: 'bool' };
      else inner = { t: 'union', of: rest };
      if (hasNull || hasUndef) return { t: 'nullable', of: inner, ...(hasUndef && !hasNull ? { undef: true } : {}) };
      return inner;
    }
    case K.TypeLiteral:
      return {
        t: 'obj',
        fields: node.members
          .filter((m) => ts.isPropertySignature(m) || ts.isMethodSignature(m))
          .map((m) =>
            ts.isMethodSignature(m)
              ? { name: m.name.getText(), type: { t: 'fn', params: m.parameters.map((p) => ({ name: p.name.getText(), type: conv(p.type, undefined, ctx) })), ret: conv(m.type, undefined, ctx) }, method: true }
              : { name: m.name.getText(), type: conv(m.type, d?.obj?.[m.name.getText()], ctx), ...(m.questionToken ? { optional: true } : {}) },
          ),
      };
    case K.FunctionType:
      return { t: 'fn', params: node.parameters.map((p) => ({ name: p.name.getText(), type: conv(p.type, undefined, ctx) })), ret: conv(node.type, undefined, ctx) };
    case K.TypeReference: {
      const name = node.typeName.getText();
      const args = node.typeArguments ?? [];
      switch (name) {
        case 'Array':
        case 'ReadonlyArray':
        case 'ArrayLike':
          return { t: 'array', of: conv(args[0], d?.arr, ctx) };
        case 'Map':
        case 'ReadonlyMap':
          return { t: 'map', k: conv(args[0], d?.map?.k, ctx), v: conv(args[1], d?.map?.v, ctx) };
        case 'Set':
        case 'ReadonlySet':
          return { t: 'set', of: conv(args[0], d?.set, ctx) };
        case 'Record':
          return { t: 'record', k: conv(args[0], undefined, ctx), v: conv(args[1], d ? mergeObjFields(d) : undefined, ctx) };
        case 'Readonly':
          return conv(args[0], d, ctx);
        case 'Promise':
          return { t: 'promise', of: conv(args[0], d, ctx) };
        case 'Iterable':
        case 'Iterator':
        case 'IterableIterator':
        case 'AsyncIterable':
          return { t: 'iter', of: conv(args[0], undefined, ctx) };
        case 'Generator':
        case 'AsyncGenerator':
          return { t: 'gen', of: conv(args[0], undefined, ctx) };
      }
      if (ctx.typeParams.has(name)) return fromRuntime(d); // generic T: resolved from what the tests pass
      ctx.named(name, d);
      return { t: 'ref', name };
    }
    default:
      return { t: 'unknown', ts: node.getText().slice(0, 80) };
  }
}

function mergeObjFields(d) {
  // Record<string, V>: the runtime saw a plain object; merge the descriptors of all its values.
  const vals = Object.values(d.obj ?? {});
  return vals.reduce((a, b) => ({ ...a, ...b, arr: a?.arr ?? b?.arr, max: Math.max(a?.max ?? 0, b?.max ?? 0) }), undefined);
}

/** A type only known at runtime (generic T / unknown): guess from the recorded kinds. */
function fromRuntime(d) {
  if (!d || !d.n) return { t: 'unknown' };
  const kinds = ['int', 'float', 'str', 'bool', 'arr', 'obj', 'map', 'set', 'inst'].filter((k) => d[k]);
  if (kinds.length === 1 || (kinds.length === 2 && d.int && d.float)) {
    if (d.float) return { t: 'double' };
    if (d.int) return numType(d);
    if (d.str) return { t: 'string' };
    if (d.bool) return { t: 'bool' };
    if (d.arr) return { t: 'array', of: fromRuntime(d.arr) };
  }
  return { t: 'unknown', runtime: kinds };
}

const has = (n, kind) => n.modifiers?.some((m) => m.kind === kind);
const isTodo = (node) => /throw new Error\(\s*['"`]TODO/.test(node.getText());

function paramList(fn, desc, prefix, ctx) {
  return fn.parameters.map((p, i) => ({
    name: p.name.getText(),
    type: conv(p.type ?? null, desc(`${prefix}#${i}`), ctx) ?? { t: 'unknown' },
    ...(p.initializer ? { default: p.initializer.getText() } : {}),
    ...(p.questionToken ? { optional: true } : {}),
    ...(p.dotDotDotToken ? { rest: true } : {}),
  }));
}

/** Untyped params with a default value: infer from the default (e.g. `val = 0`). */
function fixUntyped(params, fn, desc, prefix) {
  params.forEach((p, i) => {
    const node = fn.parameters[i];
    if (node.type) return;
    const d = desc(`${prefix}#${i}`);
    if (node.initializer?.kind === K.NumericLiteral) p.type = numType(d);
    else if (node.initializer?.kind === K.StringLiteral) p.type = { t: 'string' };
    else if (node.initializer && [K.TrueKeyword, K.FalseKeyword].includes(node.initializer.kind)) p.type = { t: 'bool' };
    else p.type = fromRuntime(d);
  });
}

function levelsOf(testSrc, names) {
  // Top-level describe('L1 · ...') blocks: which export names appear inside each.
  const out = {};
  const re = /^describe\(\s*['"`](L\d)\b/gm;
  const marks = [...testSrc.matchAll(re)].map((m) => ({ level: m[1], at: m.index }));
  marks.forEach((m, i) => {
    const chunk = testSrc.slice(m.at, marks[i + 1]?.at ?? testSrc.length);
    for (const n of names) if (new RegExp(`\\b${n}\\b`).test(chunk)) (out[n] ??= new Set()).add(m.level);
  });
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v].sort()]));
}

function buildSpec(qdir, rec) {
  const file = join(qdir, 'src/index.ts');
  const src = readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true);
  const desc = (k) => rec[k];
  const namedDescs = new Map();
  const typeDecls = new Map();
  sf.forEachChild((n) => {
    if ((ts.isTypeAliasDeclaration(n) || ts.isInterfaceDeclaration(n) || ts.isClassDeclaration(n)) && n.name) typeDecls.set(n.name.text, n);
  });
  const mkCtx = (typeParams = []) => ({
    typeParams: new Set(typeParams),
    named(name, d) {
      if (!namedDescs.has(name)) namedDescs.set(name, []);
      if (d) namedDescs.get(name).push(d);
    },
  });
  const exportsOut = [];
  sf.forEachChild((n) => {
    if (!has(n, K.ExportKeyword)) return;
    if (ts.isFunctionDeclaration(n) && n.name) {
      const name = n.name.text;
      const ctx = mkCtx(n.typeParameters?.map((t) => t.name.text));
      const params = paramList(n, desc, name, ctx);
      fixUntyped(params, n, desc, name);
      exportsOut.push({
        kind: 'function',
        name,
        user: isTodo(n),
        mutates: rec[`${name}#mutates`] ? !!rec[`${name}#mutates`].bool : true,
        ...(Object.keys(rec).some((k) => k.startsWith(`${name}#`) && k.endsWith('#reuse') && rec[k].bool) ? { volatile: true } : {}),
        params,
        ret: n.type ? conv(n.type, desc(`${name}#ret`), ctx) : fromRuntime(desc(`${name}#ret`)),
        ...(has(n, K.AsyncKeyword) ? { async: true } : {}),
        ...(n.asteriskToken ? { generator: true } : {}),
      });
    } else if (ts.isClassDeclaration(n) && n.name) {
      const name = n.name.text;
      const ctx = mkCtx(n.typeParameters?.map((t) => t.name.text));
      const methods = [];
      const fields = [];
      let ctor = { params: [] };
      for (const m of n.members) {
        const priv = has(m, K.PrivateKeyword) || has(m, K.ProtectedKeyword) || (m.name && m.name.kind === K.PrivateIdentifier);
        if (ts.isConstructorDeclaration(m)) {
          ctor = { params: paramList(m, desc, `${name}.constructor`, ctx) };
          fixUntyped(ctor.params, m, desc, `${name}.constructor`);
          // constructor(public x: number) parameter properties are fields too
          m.parameters.forEach((p, i) => {
            if (has(p, K.PublicKeyword) || has(p, K.ReadonlyKeyword)) fields.push({ name: p.name.getText(), type: ctor.params[i].type });
          });
        } else if (ts.isMethodDeclaration(m) && !priv) {
          const mn = m.name.getText();
          const st = has(m, K.StaticKeyword);
          const key = st ? `${name}::${mn}` : `${name}.${mn}`;
          const mctx = mkCtx([...ctx.typeParams, ...(m.typeParameters?.map((t) => t.name.text) ?? [])]);
          const params = paramList(m, desc, key, mctx);
          fixUntyped(params, m, desc, key);
          methods.push({
            name: mn,
            mutates: rec[`${key}#mutates`] ? !!rec[`${key}#mutates`].bool : true,
            ...(Object.keys(rec).some((k) => k.startsWith(`${key}#`) && k.endsWith('#reuse') && rec[k].bool) ? { volatile: true } : {}),
            params,
            ret: m.type ? conv(m.type, desc(`${key}#ret`), mctx) : fromRuntime(desc(`${key}#ret`)),
            ...(st ? { static: true } : {}),
            ...(has(m, K.AsyncKeyword) ? { async: true } : {}),
            ...(m.asteriskToken ? { generator: true } : {}),
          });
        } else if (ts.isGetAccessorDeclaration(m) && !priv) {
          const mn = m.name.getText();
          methods.push({ name: mn, getter: true, params: [], ret: m.type ? conv(m.type, desc(`${name}.${mn}#get`), ctx) : fromRuntime(desc(`${name}.${mn}#get`)) });
        } else if (ts.isPropertyDeclaration(m) && !priv && !has(m, K.StaticKeyword)) {
          const fn = m.name.getText();
          fields.push({ name: fn, type: m.type ? conv(m.type, desc(`${name}.field:${fn}`), ctx) : fromRuntime(desc(`${name}.field:${fn}`)) });
        }
      }
      const user = isTodo(n);
      const extendsError = /Error$/.test(n.heritageClauses?.find((h) => h.token === K.ExtendsKeyword)?.types[0]?.expression.getText() ?? '');
      const isNode = !user && !extendsError && methods.filter((x) => !x.static).length === 0 && fields.length > 0;
      const ext = n.heritageClauses?.find((h) => h.token === K.ExtendsKeyword)?.types[0]?.expression.getText();
      exportsOut.push({ kind: 'class', name, user, role: isNode ? 'node' : 'object', ...(ext ? { extends: ext } : {}), ctor, fields, methods, ...(n.typeParameters?.length ? { generic: n.typeParameters.map((t) => t.name.text) } : {}) });
    } else if (ts.isVariableStatement(n)) {
      for (const dcl of n.declarationList.declarations) {
        const name = dcl.name.getText();
        const init = dcl.initializer;
        if (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
          const ctx = mkCtx(init.typeParameters?.map((t) => t.name.text));
          const params = paramList(init, desc, name, ctx);
          exportsOut.push({ kind: 'function', name, user: isTodo(init), params, ret: init.type ? conv(init.type, desc(`${name}#ret`), ctx) : fromRuntime(desc(`${name}#ret`)), const: true });
        } else {
          exportsOut.push({ kind: 'const', name, user: false });
        }
      }
    }
  });
  // Named types (aliases, interfaces, node classes) referenced from the exports, with merged runtime descriptors.
  const types = {};
  const done = new Set();
  let changed = true;
  while (changed) {
    changed = false;
    for (const [name, ds] of [...namedDescs]) {
      if (done.has(name)) continue;
      done.add(name);
      changed = true;
      const decl = typeDecls.get(name);
      if (!decl) {
        types[name] = { kind: 'external' };
        continue;
      }
      const merged = ds.reduce((a, b) => mergeDesc(a, b), undefined);
      const ctx = mkCtx(decl.typeParameters?.map((t) => t.name.text));
      if (ts.isTypeAliasDeclaration(decl)) types[name] = { kind: 'alias', type: conv(decl.type, merged, ctx) };
      else if (ts.isInterfaceDeclaration(decl)) {
        const props = decl.members.filter((m) => ts.isPropertySignature(m));
        const meths = decl.members.filter((m) => ts.isMethodSignature(m));
        types[name] = {
          kind: meths.length ? 'interface' : 'struct',
          fields: props.map((m) => ({ name: m.name.getText(), type: conv(m.type, merged?.obj?.[m.name.getText()], ctx), ...(m.questionToken ? { optional: true } : {}) })),
          ...(meths.length ? { methods: meths.map((m) => ({ name: m.name.getText(), params: m.parameters.map((p) => ({ name: p.name.getText(), type: conv(p.type, undefined, ctx) })), ret: conv(m.type, undefined, ctx) })) } : {}),
        };
      } else if (ts.isClassDeclaration(decl)) {
        types[name] = { kind: 'class' }; // described in exports
      }
    }
  }
  return { exports: exportsOut, types };
}

function mergeDesc(a, b) {
  if (!a) return b;
  if (!b) return a;
  const o = { ...a, ...b, n: (a.n ?? 0) + (b.n ?? 0) };
  for (const k of ['int', 'long', 'float', 'nonfinite', 'str', 'bool', 'nul', 'undef']) o[k] = a[k] || b[k] || undefined;
  o.max = Math.max(a.max ?? 0, b.max ?? 0) || undefined;
  if (a.arr || b.arr) o.arr = mergeDesc(a.arr, b.arr);
  if (a.obj || b.obj) {
    o.obj = { ...a.obj };
    for (const [k, v] of Object.entries(b.obj ?? {})) o.obj[k] = mergeDesc(o.obj[k], v);
  }
  return o;
}

// ── which languages can express which types ─────────────────────────────────
function walk(t, f) {
  if (!t || typeof t !== 'object') return;
  f(t);
  for (const k of ['of', 'k', 'v', 'ret']) if (t[k]) walk(t[k], f);
  for (const k of ['items', 'params', 'fields']) for (const x of t[k] ?? []) walk(x.type ?? x, f);
}
const STATIC_BAD = new Set(['unknown', 'fn', 'iter', 'gen', 'promise', 'bigint', 'union', 'this', 'obj-union']);

function problemsFor(lang, spec) {
  // returns { exportName: reason } for user exports the language cannot do
  const bad = {};
  const typeBad = (t, seen = new Set()) => {
    let reason = null;
    walk(t, (x) => {
      if (reason) return;
      if (STATIC_BAD.has(x.t)) reason = x.t === 'unknown' ? 'a value whose type is only known at runtime' : x.t === 'fn' ? 'a callback function' : x.t === 'iter' || x.t === 'gen' ? 'a lazy iterator/generator' : x.t === 'promise' ? 'async code' : x.t;
      if (x.t === 'ref' && !seen.has(x.name)) {
        seen.add(x.name);
        const d = spec.types[x.name];
        if (d?.kind === 'alias') reason = reason ?? typeBad(d.type, seen);
        if (d?.kind === 'struct') for (const f of d.fields) reason = reason ?? typeBad(f.type, seen);
        if (d?.kind === 'interface') reason = reason ?? 'an interface with methods (a callback object)';
        if (d?.kind === 'external') reason = reason ?? `the external type ${x.name}`;
      }
    });
    return reason;
  };
  for (const e of spec.exports) {
    if (!e.user) continue;
    if (lang === 'js') continue;
    if (lang === 'python') continue; // dynamic: everything maps (validated by running solutions)
    if (e.kind === 'function') {
      if (e.generator) bad[e.name] = 'it is a generator';
      else if (e.async) bad[e.name] = 'it is async';
      else for (const p of [...e.params.map((p) => p.type), e.ret]) bad[e.name] = bad[e.name] ?? typeBad(p) ?? undefined;
    } else if (e.kind === 'class') {
      if (e.generic) {
        /* generic params resolved from runtime already */
      }
      for (const m of e.methods) {
        if (m.generator) bad[e.name] = bad[e.name] ?? `${m.name} is a generator`;
        else if (m.async) bad[e.name] = bad[e.name] ?? `${m.name} is async`;
        for (const p of [...m.params.map((p) => p.type), m.ret]) {
          const r = typeBad(p);
          if (r) bad[e.name] = bad[e.name] ?? `${m.name} uses ${r}`;
        }
      }
      for (const p of e.ctor.params) {
        const r = typeBad(p.type);
        if (r) bad[e.name] = bad[e.name] ?? `its constructor uses ${r}`;
      }
    }
    if (bad[e.name] === undefined) delete bad[e.name];
  }
  // exported node classes used by user exports must themselves be expressible
  return bad;
}

const LABEL = { js: 'JavaScript', python: 'Python', java: 'Java', cpp: 'C++' };

function languagesFor(trackName, spec, levels) {
  const langs = trackName === 'dsa' ? ['js', 'python', 'java', 'cpp'] : trackName === 'ai' ? ['js', 'python'] : [];
  const all = ['L1', 'L2', 'L3'].filter((l) => Object.values(levels).some((ls) => ls.includes(l)));
  const out = {};
  for (const lang of langs) {
    const bad = problemsFor(lang, spec);
    const badLevels = new Set();
    const notes = [];
    for (const [name, reason] of Object.entries(bad)) {
      for (const l of levels[name] ?? all) badLevels.add(l);
      notes.push(`${name}: ${reason}`);
    }
    const ok = all.filter((l) => !badLevels.has(l));
    if (!ok.length) continue;
    out[lang] = { levels: ok, ...(Object.keys(bad).length ? { unsupported: bad } : {}), ...(badLevels.size ? { note: `${[...badLevels].sort().join(', ')} ${badLevels.size > 1 ? 'are' : 'is'} TypeScript/JavaScript-only in ${LABEL[lang]} for now (${notes.join('; ')}).` } : {}) };
  }
  return out;
}

const trackName = track.split('/').at(-1);
// Hand-kept exceptions, found by running the reference solutions: levels a language can't do faithfully yet,
// and single heavy tests to skip for a language (e.g. 2 million calls in one test).
const overridesPath = join(resolve(new URL('.', import.meta.url).pathname), '../overrides.json');
const OVERRIDES = existsSync(overridesPath) ? JSON.parse(readFileSync(overridesPath, 'utf8')) : {};
function applyOverrides(qid, languages) {
  const o = OVERRIDES[qid];
  const skipTests = {};
  if (!o) return skipTests;
  for (const [langKey, rule] of Object.entries(o)) {
    if (langKey.startsWith('_')) continue;
    const langs = langKey === '*' ? Object.keys(languages).filter((l) => l !== 'js') : [langKey];
    for (const lang of langs) {
      const L = languages[lang];
      if (!L) continue;
      if (rule.dropLevels?.length) {
        L.levels = L.levels.filter((l) => !rule.dropLevels.includes(l));
        const msg = `${rule.dropLevels.join(', ')} ${rule.dropLevels.length > 1 ? 'are' : 'is'} TypeScript/JavaScript-only in ${LABEL[lang]} for now: ${rule.reason}`;
        L.note = L.note ? `${L.note} ${msg}` : msg;
        if (!L.levels.length) delete languages[lang];
      }
      if (rule.skipTests?.length) skipTests[lang] = [...(skipTests[lang] ?? []), ...rule.skipTests];
    }
  }
  return skipTests;
}
let count = 0;
const summary = {};
for (const q of readdirSync(track).filter((d) => /^\d/.test(d) && d.includes(filter)).sort()) {
  const qdir = join(track, q);
  if (!existsSync(join(qdir, 'src/index.ts'))) continue;
  const recFile = join(resolve(recArg), `${q}.json`);
  const rec = existsSync(recFile) ? JSON.parse(readFileSync(recFile, 'utf8')) : {};
  const spec = buildSpec(qdir, rec);
  const testSrc = existsSync(join(qdir, 'tests/index.test.ts')) ? readFileSync(join(qdir, 'tests/index.test.ts'), 'utf8') : '';
  const levels = levelsOf(testSrc, spec.exports.map((e) => e.name));
  const languages = languagesFor(trackName, spec, levels);
  const skipTests = applyOverrides(`${trackName}/${q}`, languages);
  const throwsNames = new Set();
  for (const k of Object.keys(rec)) {
    const m = /^(?:[A-Za-z_$][\w$]*\.)?([A-Za-z_$][\w$]*)#throws$/.exec(k);
    if (m) throwsNames.add(m[1]);
  }
  for (const m of testSrc.matchAll(/expect\(\s*(?:async\s*)?\(\)\s*=>([\s\S]{0,600}?)\)\s*(?:\.rejects)?\s*\.(?:not\.)?toThrow/g)) for (const c of m[1].matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)) throwsNames.add(c[1]);
  const bridge = { version: 1, track: trackName, question: q, languages, levels, exports: spec.exports, types: spec.types, throws: [...throwsNames].sort(), ...(Object.keys(skipTests).length ? { skipTests } : {}), starter: readFileSync(join(qdir, 'src/index.ts'), 'utf8'), recorded: Object.keys(rec).length > 0 };
  writeFileSync(join(qdir, 'bridge.json'), JSON.stringify(bridge, null, 1) + '\n');
  for (const [l, v] of Object.entries(languages)) {
    summary[l] ??= { full: 0, partial: 0 };
    summary[l][v.levels.length === ['L1', 'L2', 'L3'].filter((x) => Object.values(levels).some((ls) => ls.includes(x))).length ? 'full' : 'partial']++;
  }
  count++;
}
console.log(`wrote ${count} bridge.json files`, JSON.stringify(summary));
