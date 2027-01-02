// Runs a track's tests against its reference solutions with every export wrapped by record-runtime.mjs.
//   node record.mjs <track-dir> <out-dir> [filter]
// Writes <out-dir>/<question>.json: slot -> runtime kinds (ints, longs, floats, element kinds, ...).
import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const [trackArg, outArg, filter = ''] = process.argv.slice(2);
const track = resolve(trackArg);
const out = resolve(outArg);
mkdirSync(out, { recursive: true });

const runtime = join(here, 'record-runtime.mjs');
const cfg = join(out, 'record.vitest.config.mjs');
writeFileSync(
  cfg,
  `import { readFileSync } from 'node:fs';
const RT = ${JSON.stringify(runtime)}, OUT = ${JSON.stringify(out)};
const names = (src) => [...new Set([...src.matchAll(/^export\\s+(?:async\\s+)?(?:function\\*?|class|const|let|var)\\s+([A-Za-z_$][\\w$]*)/gm)].map((m) => m[1]))];
export default {
  plugins: [{
    name: 'qb-record', enforce: 'pre',
    async resolveId(source, importer) {
      if (!importer || !importer.includes('/tests/') || !source.startsWith('../src')) return null;
      const sol = importer.replace(/\\/tests\\/[^/]+$/, '/solution/index.ts');
      return '\\0qbrec:' + sol;
    },
    load(id) {
      if (!id.startsWith('\\0qbrec:')) return null;
      const sol = id.slice(7);
      const q = sol.split('/').at(-3);
      const ns = names(readFileSync(sol, 'utf8'));
      return [
        'import * as M from ' + JSON.stringify(sol) + ';',
        'import { wrapModule, flush } from ' + JSON.stringify(RT) + ';',
        "import { afterAll } from 'vitest';",
        'const W = wrapModule(M);',
        'afterAll(() => { flush(' + JSON.stringify(OUT + '/') + ' + ' + JSON.stringify(q) + " + '.json'); for (const k of Object.keys(globalThis.__QB_REC)) delete globalThis.__QB_REC[k]; });",
        ...ns.map((n) => 'export const ' + n + ' = W[' + JSON.stringify(n) + '];'),
      ].join('\\n');
    },
  }],
  test: { include: ['**/tests/**/*.test.ts'], exclude: ['node_modules/**'], testTimeout: 60000, pool: 'forks', isolate: true },
};
`,
);
const vitest = join(track, 'node_modules/vitest/vitest.mjs');
const args = [vitest, 'run', '--config', cfg, '--root', track, '--reporter', 'dot'];
if (filter) args.push(filter);
const r = spawnSync(process.execPath, args, { cwd: track, stdio: 'inherit', env: { ...process.env, NO_COLOR: '1' } });
const files = readdirSync(out).filter((f) => f.endsWith('.json'));
console.log(`\nrecorded ${files.length} questions into ${out} (vitest exit ${r.status})`);
