// Writes <question>/starters/* for every language in its bridge.json (index.js, solution.py, Solution.java, solution.cpp).
//   node starters.mjs <track-dir> [filter] [--langs js,python,java,cpp]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const track = resolve(argv[0]);
const filter = argv[1] && !argv[1].startsWith('--') ? argv[1] : '';
const only = argv.includes('--langs') ? argv[argv.indexOf('--langs') + 1].split(',') : null;
const require = createRequire(join(track, 'package.json'));
const ts = require('typescript');

export const snake = (n) => n.replace(/(?<=[a-z0-9])([A-Z])/g, '_$1').toLowerCase();

function resolveT(t, spec) {
  let g = 0;
  while (t?.t === 'ref' && spec.types[t.name]?.kind === 'alias' && g++ < 20) t = spec.types[t.name].type;
  return t;
}

// ── Python ──────────────────────────────────────────────────────────────────
function pyType(t, spec) {
  if (!t) return 'Any';
  switch (t.t) {
    case 'int':
    case 'long':
      return 'int';
    case 'double':
      return 'float';
    case 'bool':
      return 'bool';
    case 'string':
      return 'str';
    case 'void':
    case 'undefined':
      return 'None';
    case 'bigint':
      return 'int';
    case 'nullable':
      return `Optional[${pyType(t.of, spec)}]`;
    case 'array':
      return `List[${pyType(t.of, spec)}]`;
    case 'tuple':
      return t.items.every((x) => JSON.stringify(x) === JSON.stringify(t.items[0])) ? `List[${pyType(t.items[0], spec)}]` : `Tuple[${t.items.map((x) => pyType(x, spec)).join(', ')}]`;
    case 'map':
      return `Dict[${pyType(t.k, spec)}, ${pyType(t.v, spec)}]`;
    case 'record':
      return `Dict[str, ${pyType(t.v, spec)}]`;
    case 'set':
      return `Set[${pyType(t.of, spec)}]`;
    case 'obj':
      return 'dict';
    case 'fn':
      return `Callable[[${t.params.map((p) => pyType(p.type, spec)).join(', ')}], ${pyType(t.ret, spec)}]`;
    case 'promise':
      return pyType(t.of, spec);
    case 'iter':
      return `Iterable[${pyType(t.of, spec)}]`;
    case 'gen':
      return `Iterator[${pyType(t.of, spec)}]`;
    case 'literal':
      return 'str';
    case 'ref': {
      const d = spec.types[t.name];
      if (d?.kind === 'alias') return pyType(d.type, spec);
      if (d?.kind === 'struct') return 'dict';
      return `'${t.name}'`;
    }
    default:
      return 'Any';
  }
}

/** Describes dict shapes so a Python learner knows which keys to return. */
function shapeNote(t, spec, seen = new Set()) {
  t = resolveT(t, spec);
  if (!t) return '';
  if (t.t === 'nullable' || t.t === 'array' || t.t === 'promise' || t.t === 'set') return shapeNote(t.of, spec, seen);
  if (t.t === 'obj') return `{${t.fields.map((f) => `'${f.name}': ${pyType(f.type, spec)}`).join(', ')}}`;
  if (t.t === 'ref' && spec.types[t.name]?.kind === 'struct' && !seen.has(t.name)) {
    seen.add(t.name);
    return `${t.name} = {${spec.types[t.name].fields.map((f) => `'${f.name}': ${pyType(f.type, spec)}`).join(', ')}}`;
  }
  return '';
}

function jsDocs(starterTs) {
  // export name -> doc comment text (without * markers)
  const sf = ts.createSourceFile('x.ts', starterTs, ts.ScriptTarget.Latest, true);
  const docs = {};
  sf.forEachChild((n) => {
    const name = n.name?.text ?? (ts.isVariableStatement(n) ? n.declarationList.declarations[0]?.name.getText() : null);
    if (!name) return;
    const ranges = ts.getLeadingCommentRanges(starterTs, n.getFullStart()) ?? [];
    const text = ranges
      .map((r) => starterTs.slice(r.pos, r.end))
      .filter((c) => c.startsWith('/**'))
      .map((c) => c.replace(/^\/\*\*\s?|\s*\*\/$/g, '').split('\n').map((l) => l.replace(/^\s*\* ?/, '')).join('\n').trim())
      .join('\n');
    if (text) docs[name] = text;
    if (ts.isClassDeclaration(n)) {
      for (const m of n.members) {
        const mr = ts.getLeadingCommentRanges(starterTs, m.getFullStart()) ?? [];
        const mt = mr.map((r) => starterTs.slice(r.pos, r.end)).filter((c) => c.startsWith('/**')).map((c) => c.replace(/^\/\*\*\s?|\s*\*\/$/g, '').split('\n').map((l) => l.replace(/^\s*\* ?/, '')).join('\n').trim()).join('\n');
        if (mt && m.name) docs[`${name}.${m.name.getText()}`] = mt;
      }
    }
  });
  return docs;
}

const tsToPy = (s) =>
  s
    .replace(/\bnull\b/g, 'None')
    .replace(/\btrue\b/g, 'True')
    .replace(/\bfalse\b/g, 'False')
    .replace(/\bundefined\b/g, 'None')
    .replace(/`([^`]+)`/g, '$1');

function pyDoc(text, indent) {
  if (!text) return '';
  const lines = tsToPy(text).split('\n');
  return `${indent}"""${lines.join(`\n${indent}`).replace(/"""/g, "'''")}\n${indent}"""\n`;
}

function levelTag(spec, name) {
  const ls = spec.levels?.[name];
  return ls?.length ? `  # ${ls.join(', ')}` : '';
}

const PY_KEYWORDS = new Set(['False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield', 'match', 'case', 'type']);
const pyName = (n) => {
  const s = snake(n);
  return PY_KEYWORDS.has(s) ? `${s}_` : s;
};
/** A TS default that is a plain literal becomes the Python literal; anything else becomes None. */
function pyDefault(text) {
  const t = text.trim();
  if (t === 'null' || t === 'undefined' || t === '[]' || t === '{}') return 'None';
  if (t === 'true') return 'True';
  if (t === 'false') return 'False';
  if (/^-?[\d_]+(\.\d+)?(e-?\d+)?$/i.test(t)) return t;
  if (/^'[^'\\]*'$/.test(t) || /^"[^"\\]*"$/.test(t)) return t;
  if (t === 'Infinity' || t === 'Number.POSITIVE_INFINITY') return "float('inf')";
  if (t === '-Infinity') return "float('-inf')";
  return 'None';
}

function pyParams(params, spec) {
  return params.map((p) => {
    const ann = pyType(p.type, spec);
    let def = '';
    if (p.default !== undefined) def = ` = ${pyDefault(p.default)}`;
    else if (p.optional) def = ' = None';
    return `${p.rest ? '*' : ''}${pyName(p.name)}: ${ann}${def}`;
  });
}

export function pythonStarter(spec, starterTs) {
  const docs = jsDocs(starterTs);
  const lang = spec.languages.python;
  const out = [];
  out.push('# Write your solution here. The tests call these functions and classes; keep their names.');
  out.push('# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).');
  out.push('# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.');
  const nodes = spec.exports.filter((e) => e.kind === 'class' && e.role === 'node');
  if (nodes.length) {
    out.push('#');
    out.push('# Provided for you (already defined; do not redefine):');
    for (const n of nodes) {
      const args = n.ctor.params.map((p) => `${p.name}${p.default !== undefined ? '=' + tsToPy(p.default).replace(/^\[\]$/, 'None') : p.optional ? '=None' : ''}`).join(', ');
      out.push(`#   class ${n.name}:`);
      out.push(`#       def __init__(self${args ? ', ' + args : ''}): ${n.fields.map((f) => `self.${f.name}`).join(', ')}`);
    }
  }
  const given = spec.exports.filter((e) => !e.user && e.kind !== 'class' && e.kind !== 'const');
  const consts = spec.exports.filter((e) => e.kind === 'const');
  if (consts.length) {
    out.push('#');
    out.push(`# Constants from the question: ${consts.map((c) => c.name).join(', ')} (define them yourself if you need them).`);
  }
  if (lang?.note) {
    out.push('#');
    out.push(`# Note: ${lang.note}`);
  }
  if (given.length) {
    out.push('#');
    out.push(`# The tests use their own helpers (${given.map((g) => g.name).join(', ')}); you don't need to write them.`);
  }
  out.push('');
  for (const e of spec.exports) {
    if (!e.user) continue;
    if (lang?.unsupported?.[e.name]) continue;
    if (e.kind === 'function') {
      const note = shapeNote(e.ret, spec);
      out.push('');
      out.push(`def ${snake(e.name)}(${pyParams(e.params, spec).join(', ')}) -> ${e.generator ? `Iterator[${pyType(e.ret?.of, spec)}]` : pyType(e.ret, spec)}:${levelTag(spec, e.name)}`);
      const doc = [docs[e.name], note ? `Returns ${note}` : ''].filter(Boolean).join('\n\n');
      if (doc) out.push(pyDoc(doc, '    ').replace(/\n$/, ''));
      out.push(e.async ? '    # This is async in the tests; a plain function or an async def both work.' : null);
      out.push('    raise NotImplementedError');
      out.push('');
    } else if (e.kind === 'class') {
      out.push('');
      out.push(`class ${e.name}:${levelTag(spec, e.name)}`);
      if (docs[e.name]) out.push(pyDoc(docs[e.name], '    ').replace(/\n$/, ''));
      out.push(`    def __init__(self${e.ctor.params.length ? ', ' + pyParams(e.ctor.params, spec).join(', ') : ''}):`);
      out.push('        pass');
      for (const m of e.methods) {
        out.push('');
        if (m.getter) {
          out.push('    @property');
          out.push(`    def ${snake(m.name)}(self) -> ${pyType(m.ret, spec)}:`);
        } else if (m.static) {
          out.push('    @staticmethod');
          out.push(`    def ${snake(m.name)}(${pyParams(m.params, spec).join(', ')}) -> ${pyType(m.ret, spec)}:`);
        } else {
          out.push(`    def ${snake(m.name)}(self${m.params.length ? ', ' + pyParams(m.params, spec).join(', ') : ''}) -> ${m.ret?.t === 'this' ? `'${e.name}'` : pyType(m.ret, spec)}:`);
        }
        const note = shapeNote(m.ret, spec);
        const doc = [docs[`${e.name}.${m.name}`], note ? `Returns ${note}` : ''].filter(Boolean).join('\n\n');
        if (doc) out.push(pyDoc(doc, '        ').replace(/\n$/, ''));
        out.push(m.ret?.t === 'this' ? '        return self' : '        raise NotImplementedError');
      }
      // public fields the tests read
      for (const f of e.fields ?? []) {
        if (e.methods.some((m) => m.name === f.name)) continue;
        out.push('');
        out.push(`    # The tests read self.${f.name} (${pyType(f.type, spec)}).`);
      }
      out.push('');
    }
  }
  return out.filter((l) => l !== null).join('\n').replace(/\n{3,}/g, '\n\n\n').trimEnd() + '\n';
}

// ── JavaScript ──────────────────────────────────────────────────────────────
export function jsStarter(starterTs) {
  const js = ts.transpileModule(starterTs, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, removeComments: false } }).outputText;
  return js.replace(/^export \{\};\s*$/m, '').trimEnd() + '\n';
}

// ── main ────────────────────────────────────────────────────────────────────
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const gens = {};
  for (const l of ['java', 'cpp']) {
    const p = join(here, `../runtime/${l}/gen.mjs`);
    if (existsSync(p)) gens[l] = await import(pathToFileURL(p).href);
  }
  let n = 0;
  for (const q of readdirSync(track).filter((d) => /^\d/.test(d) && d.includes(filter)).sort()) {
    const qdir = join(track, q);
    if (!existsSync(join(qdir, 'bridge.json'))) continue;
    const spec = JSON.parse(readFileSync(join(qdir, 'bridge.json'), 'utf8'));
    const starterTs = readFileSync(join(qdir, 'src/index.ts'), 'utf8');
    mkdirSync(join(qdir, 'starters'), { recursive: true });
    const want = (l) => spec.languages[l] && (!only || only.includes(l));
    if (want('js')) writeFileSync(join(qdir, 'starters/index.js'), jsStarter(starterTs));
    if (want('python')) writeFileSync(join(qdir, 'starters/solution.py'), pythonStarter(spec, starterTs));
    if (want('java') && gens.java) writeFileSync(join(qdir, 'starters/Solution.java'), gens.java.starter(spec, jsDocs(starterTs)));
    if (want('cpp') && gens.cpp) writeFileSync(join(qdir, 'starters/solution.cpp'), gens.cpp.starter(spec, jsDocs(starterTs)));
    n++;
  }
  console.log(`starters written for ${n} questions`);
}
