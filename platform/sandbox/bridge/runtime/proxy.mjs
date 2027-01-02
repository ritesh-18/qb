// Generates the src/index.ts that the (unchanged) tests import when the learner writes Python / Java / C++.
// Given code from the TypeScript starter (node classes, helpers, constants, types) is kept verbatim; every
// export the learner has to write (its body has `throw new Error('TODO')`) is forwarded to the native program.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

function loadTs() {
  for (const p of ['/bank/node_modules/typescript', 'typescript']) {
    try {
      return require(p);
    } catch {}
  }
  // vitest ships esbuild, not typescript: fall back to the copy vendored next to this file (see Dockerfile)
  return require('./vendor/typescript.js');
}

/**
 * @param {string} starterTs  the TypeScript starter (src/index.ts)
 * @param {object} spec       bridge.json
 * @param {object} cfg        bridge config for createBridge (cmd, cwd, lang, label, factor, callTimeoutMs)
 * @param {string} clientPath absolute path of client.mjs
 */
export function makeProxy(starterTs, spec, cfg, clientPath, ts = loadTs()) {
  const K = ts.SyntaxKind;
  const sf = ts.createSourceFile('index.ts', starterTs, ts.ScriptTarget.Latest, true);
  const user = new Map(spec.exports.filter((e) => e.user).map((e) => [e.name, e]));
  const edits = []; // [start, end, text]
  const nodeNames = new Set(spec.exports.filter((e) => e.kind === 'class' && e.role === 'node').map((e) => e.name));
  const has = (n, kind) => n.modifiers?.some((m) => m.kind === kind);
  const argList = (params) => {
    if (params.some((p) => !ts.isIdentifier(p.name))) return 'Array.prototype.slice.call(arguments)';
    const rest = params.find((p) => p.dotDotDotToken);
    const plain = params.filter((p) => !p.dotDotDotToken).map((p) => p.name.getText());
    return rest ? `[${plain.join(', ')}${plain.length ? ', ' : ''}...${rest.name.getText()}]` : `[${plain.join(', ')}]`;
  };
  const paramsText = (params) => params.map((p) => p.getText().replace(/^(public|private|protected|readonly)\s+/g, '').replace(/^(public|private|protected|readonly)\s+/g, '')).join(', ');

  sf.forEachChild((n) => {
    if (!has(n, K.ExportKeyword)) return;
    if (ts.isFunctionDeclaration(n) && n.name && user.has(n.name.text) && n.body) {
      const name = JSON.stringify(n.name.text);
      const args = argList(n.parameters);
      const body = n.asteriskToken
        ? `{ yield* (__qb.call(${name}, ${args}) as any); }`
        : has(n, K.AsyncKeyword) || /^Promise\s*</.test(n.type?.getText() ?? '')
          ? `{ return __qb.callAsync(${name}, ${args}) as any; }`
          : `{ return __qb.call(${name}, ${args}) as any; }`;
      edits.push([n.body.getStart(), n.body.getEnd(), body]);
    } else if (ts.isVariableStatement(n)) {
      for (const d of n.declarationList.declarations) {
        const name = d.name.getText();
        const init = d.initializer;
        if (user.has(name) && init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
          const call = has(init, K.AsyncKeyword) || /^Promise\s*</.test(init.type?.getText() ?? '') ? `__qb.callAsync(${JSON.stringify(name)}, ${argList(init.parameters)}) as any` : `__qb.call(${JSON.stringify(name)}, ${argList(init.parameters)}) as any`;
          edits.push([init.body.getStart(), init.body.getEnd(), ts.isBlock(init.body) ? `{ return ${call}; }` : `(${call})`]);
        }
      }
    } else if (ts.isClassDeclaration(n) && n.name && nodeNames.has(n.name.text)) {
      // node classes stay as written, minus their field declarations: the bridge installs tracked accessors
      for (const m of n.members) {
        if (ts.isPropertyDeclaration(m) && !has(m, K.StaticKeyword) && !m.initializer) edits.push([m.getFullStart(), m.getEnd(), '']);
      }
    } else if (ts.isClassDeclaration(n) && n.name && user.has(n.name.text)) {
      const name = n.name.text;
      const q = JSON.stringify(name);
      const tp = n.typeParameters ? `<${n.typeParameters.map((t) => t.getText()).join(', ')}>` : '';
      const lines = [`export class ${name}${tp} {`];
      const ctor = n.members.find((m) => ts.isConstructorDeclaration(m));
      lines.push(`  constructor(${ctor ? paramsText(ctor.parameters) : ''}) { __qb.construct(this, ${q}, ${ctor ? argList(ctor.parameters) : '[]'}); }`);
      const seen = new Set();
      for (const m of n.members) {
        const priv = has(m, K.PrivateKeyword) || has(m, K.ProtectedKeyword) || (m.name && m.name.kind === K.PrivateIdentifier);
        if (priv || !m.name) continue;
        const mn = m.name.getText();
        if (ts.isMethodDeclaration(m)) {
          const st = has(m, K.StaticKeyword);
          const mtp = m.typeParameters ? `<${m.typeParameters.map((t) => t.getText()).join(', ')}>` : '';
          const sig = `${mn}${mtp}(${paramsText(m.parameters)})`;
          const args = argList(m.parameters);
          const key = JSON.stringify(mn);
          if (st) lines.push(`  static ${sig}: any { return __qb.static(${q}, ${key}, ${args}); }`);
          else if (m.asteriskToken) lines.push(`  *${sig}: any { yield* (__qb.method(this, ${key}, ${args}) as any); }`);
          else if (has(m, K.AsyncKeyword) || /^Promise\s*</.test(m.type?.getText() ?? '')) lines.push(`  ${sig}: Promise<any> { return __qb.methodAsync(this, ${key}, ${args}); }`);
          else lines.push(`  ${sig}: any { return __qb.method(this, ${key}, ${args}); }`);
          seen.add(mn);
        } else if (ts.isGetAccessorDeclaration(m)) {
          lines.push(`  get ${mn}(): any { return __qb.get(this, ${JSON.stringify(mn)}); }`);
          seen.add(mn);
        } else if (ts.isPropertyDeclaration(m) && !has(m, K.StaticKeyword) && !seen.has(mn)) {
          lines.push(`  get ${mn}(): any { return __qb.get(this, ${JSON.stringify(mn)}); }`);
          seen.add(mn);
        }
      }
      // constructor parameter properties (constructor(public x: number))
      for (const p of ctor?.parameters ?? []) {
        if ((has(p, K.PublicKeyword) || has(p, K.ReadonlyKeyword)) && !seen.has(p.name.getText())) lines.push(`  get ${p.name.getText()}(): any { return __qb.get(this, ${JSON.stringify(p.name.getText())}); }`);
      }
      lines.push('}');
      edits.push([n.getStart(), n.getEnd(), lines.join('\n')]);
    }
  });

  let out = starterTs;
  for (const [s, e, text] of edits.sort((a, b) => b[0] - a[0])) out = out.slice(0, s) + text + out.slice(e);
  const nodes = spec.exports.filter((e) => e.kind === 'class' && e.role === 'node').map((e) => e.name);
  const classes = spec.exports.filter((e) => e.kind === 'class' && e.user).map((e) => e.name);
  const bridgeSpec = { exports: spec.exports.map((e) => (cfg.unsupported?.[e.name] ? { ...e, unsupported: cfg.unsupported[e.name] } : e)), types: spec.types, throws: spec.throws ?? [] };
  const header = [
    '// Generated by the language bridge: your code runs in ' + cfg.label + '; these stand-ins forward the tests to it.',
    '// @ts-nocheck',
    `import { createBridge } from ${JSON.stringify(clientPath)};`,
    "import { afterEach as __qbAfterEach } from 'vitest';",
    `const __qb = createBridge(${JSON.stringify({ ...cfg, unsupported: undefined, spec: bridgeSpec })});`,
    '__qbAfterEach(() => __qb.afterTest());', // frees what the test dropped
    '',
  ].join('\n');
  const errs = spec.exports.filter((e) => e.kind === 'class' && !e.user && /Error$/.test(e.extends ?? '')).map((e) => e.name);
  const footer = `\n__qb.nodes({ ${nodes.join(', ')} });\n__qb.classes({ ${classes.join(', ')} });\n__qb.errors({ ${errs.join(', ')} });\n`;
  return header + out + footer;
}
