// Lays out a non-TypeScript submission so the question's TypeScript tests can run against it.
// Shared by the sandbox runner and tools/run-local.mjs.
//   js:     the learner's index.js is src/index.js (vitest imports it directly; no bridge).
//   python: src/index.ts is a generated proxy; the learner's code runs in python/harness.py.
//   java / cpp: src/index.ts is a generated proxy; the learner's code is compiled with generated glue.
import { mkdirSync, writeFileSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { makeProxy } from './proxy.mjs';

export const LABELS = { ts: 'TypeScript', js: 'JavaScript', python: 'Python', java: 'Java', cpp: 'C++' };
export const FILE_RULES = { ts: /\.ts$/, js: /\.(js|mjs)$/, python: /\.py$/, java: /\.java$/, cpp: /\.(cpp|cc|h|hpp)$/ };
// Only part of a native call's own time counts towards a speed test (LeetCode-style allowance per language).
const FACTOR = { python: 0.3, java: 0.8, cpp: 1 };
const TEST_TIMEOUT = { js: 10_000, python: 100_000, java: 100_000, cpp: 100_000 };

function writeFiles(dir, files, rule) {
  mkdirSync(dir, { recursive: true });
  for (const [path, content] of Object.entries(files ?? {})) {
    const clean = normalize(path);
    if (clean.startsWith('..') || clean.startsWith('/') || !/^[A-Za-z0-9_\-./]+$/.test(clean) || !rule.test(clean) || typeof content !== 'string') {
      throw new Error(`Invalid file name: ${path}`);
    }
    mkdirSync(dirname(join(dir, clean)), { recursive: true });
    writeFileSync(join(dir, clean), content);
  }
}

function clip(s, n = 4000) {
  s = (s ?? '').toString();
  return s.length > n ? s.slice(0, n) + '\n…' : s;
}

/**
 * @returns {{ok:true, testTimeoutMs:number, compileMs:number} | {ok:false, error:string, compileMs?:number}}
 */
export async function prepare({ lang, files, spec, starter, workDir, runtimeDir, tsPath }) {
  const rule = FILE_RULES[lang];
  if (!rule) return { ok: false, error: `Unknown language: ${lang}` };
  if (lang === 'js') {
    writeFiles(join(workDir, 'src'), files, rule);
    return { ok: true, testTimeoutMs: TEST_TIMEOUT.js, compileMs: 0 };
  }
  if (!spec?.languages?.[lang]) return { ok: false, error: `This question isn't available in ${LABELS[lang]} yet.` };
  const native = join(workDir, 'native');
  try {
    writeFiles(native, files, rule);
  } catch (e) {
    return { ok: false, error: e.message };
  }
  writeFileSync(join(native, 'bridge.json'), JSON.stringify(spec));
  let cmd;
  const t0 = Date.now();
  if (lang === 'python') {
    const main = Object.keys(files).find((f) => /(^|\/)solution\.py$/.test(f)) ?? Object.keys(files).find((f) => f.endsWith('.py'));
    if (!main) return { ok: false, error: 'Add your code in solution.py.' };
    const chk = spawnSync('python3', ['-c', 'import sys; compile(open(sys.argv[1], encoding="utf-8").read(), "solution.py", "exec")', join(native, main)], { encoding: 'utf8', timeout: 15_000 });
    if (chk.status !== 0) {
      const lines = (chk.stderr || '').trim().split('\n');
      const i = lines.findIndex((l) => l.includes('File "solution.py"'));
      return { ok: false, error: `Python couldn't compile your code:\n${clip((i >= 0 ? lines.slice(i) : lines.slice(-6)).join('\n'))}`, compileMs: Date.now() - t0 };
    }
    cmd = ['python3', '-u', join(runtimeDir, 'python/harness.py'), join(native, 'bridge.json'), join(native, main)];
  } else if (lang === 'java' || lang === 'cpp') {
    const gen = lang === 'java' ? 'java/gen.mjs' : 'cpp/gen.mjs';
    // generated glue is compiled together with the learner's files
    const mod = await import(pathToFileURL(join(runtimeDir, gen)).href);
    const built = mod.build({ spec, files, dir: native, runtimeDir });
    if (!built.ok) return { ok: false, error: built.error, compileMs: Date.now() - t0 };
    cmd = built.cmd;
  } else {
    return { ok: false, error: `Unknown language: ${lang}` };
  }
  const compileMs = Date.now() - t0;
  skipHeavyTests(workDir, spec.skipTests?.[lang]);
  const cfg = {
    cmd,
    cwd: native,
    lang,
    label: LABELS[lang],
    factor: FACTOR[lang],
    callTimeoutMs: 6_000,
    unsupported: spec.languages[lang].unsupported ?? {},
  };
  const req = createRequire(import.meta.url);
  let ts;
  try {
    ts = req(tsPath ?? '/bank/node_modules/typescript');
  } catch {
    ts = req('typescript');
  }
  const proxy = makeProxy(starter, spec, cfg, join(runtimeDir, 'client.mjs'), ts);
  mkdirSync(join(workDir, 'src'), { recursive: true });
  writeFileSync(join(workDir, 'src/index.ts'), proxy);
  return { ok: true, testTimeoutMs: TEST_TIMEOUT[lang], compileMs };
}


/** Marks a few named tests as skipped for this language (too many calls for a process bridge). */
function skipHeavyTests(workDir, titles) {
  if (!titles?.length) return;
  const dir = join(workDir, 'tests');
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.ts')) continue;
    let src = readFileSync(join(dir, f), 'utf8');
    for (const t of titles) {
      for (const q of ["'", '"', '`']) {
        const lit = q + t.replaceAll(q, '\\' + q) + q;
        src = src.replaceAll(`it(${lit}`, `it.skip(${lit}`).replaceAll(`test(${lit}`, `test.skip(${lit}`);
      }
    }
    writeFileSync(join(dir, f), src);
  }
}
