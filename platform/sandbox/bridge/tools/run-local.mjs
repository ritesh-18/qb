// Runs a question's TypeScript tests against a solution in another language, outside the sandbox (for authoring).
//   node run-local.mjs <question-dir> <lang> <solution-file> [--level L2] [--keep]
// lang: python | java | cpp | js. Needs python3 / javac+java / g++ (+nlohmann/json) on PATH for those languages.
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const RT = process.env.QB_RUNTIME ?? join(dirname(fileURLToPath(import.meta.url)), '../runtime');
const { prepare } = await import(join(RT, 'prepare.mjs'));

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const [qArg, lang, solArg] = argv;
const level = argv.includes('--level') ? argv[argv.indexOf('--level') + 1] : null;
const qdir = resolve(qArg);
const track = dirname(qdir);
const NM = process.env.QB_NODE_MODULES ?? join(track, 'node_modules');
const work = mkdtempSync(join(tmpdir(), 'qbl-'));
mkdirSync(join(work, 'src'), { recursive: true });
cpSync(join(qdir, 'tests'), join(work, 'tests'), { recursive: true });
const files = { [basename(solArg)]: readFileSync(resolve(solArg), 'utf8') };
const spec = JSON.parse(readFileSync(join(qdir, 'bridge.json'), 'utf8'));
const starter = readFileSync(join(qdir, 'src/index.ts'), 'utf8');
const prep = await prepare({ lang, files, spec, starter, workDir: work, runtimeDir: RT, tsPath: join(NM, 'typescript') });
if (!prep.ok) {
  console.log(prep.error);
  process.exit(2);
}
writeFileSync(
  join(work, 'vitest.config.mjs'),
  `export default { test: { include: ['tests/**/*.test.ts'], testTimeout: ${prep.testTimeoutMs}, pool: 'forks', maxWorkers: 1, fileParallelism: false } };\n`,
);
const vitest = join(NM, 'vitest/vitest.mjs');
// same rule as the sandbox runner: a language with some levels TS-only runs just its supported levels
let pattern = level ? `^${level}\\b` : null;
if (!level && lang !== 'js' && spec.languages?.[lang]?.levels) {
  const all = [...new Set(Object.values(spec.levels ?? {}).flat())];
  const ok = spec.languages[lang].levels;
  if (all.some((l) => !ok.includes(l))) pattern = `^(${ok.join('|')})\\b`;
}
const args = [vitest, 'run', '--config', join(work, 'vitest.config.mjs'), '--root', work, '--reporter', 'verbose', ...(pattern ? ['--testNamePattern', pattern] : [])];
const r = spawnSync(process.execPath, args, { cwd: work, stdio: 'inherit', env: { ...process.env, NO_COLOR: '1', ...(lang !== 'js' ? { NODE_OPTIONS: '--max-old-space-size=640 --expose-gc' } : {}) } });
if (argv.includes('--keep')) console.log('work dir:', work);
process.exit(r.status ?? 1);
