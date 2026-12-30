// Runs real questions and hostile code through the sandbox (no Redis needed).
//   npm test -w @qbank/worker
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { FileMap, RunMode, SubmissionResult } from '@qbank/shared';
import { config } from './config.js';
import { ensureImage, runInSandbox } from './sandbox.js';

function readDir(dir: string): FileMap {
  const out: FileMap = {};
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith('.ts')) out[relative(dir, p)] = readFileSync(p, 'utf8');
    }
  };
  walk(dir);
  return out;
}

type Expect = (r: SubmissionResult) => string | null;
const cases: { name: string; questionId: string; mode: RunMode; files: () => FileMap; expect: Expect }[] = [];
const c = config.contentDir;
const hostile = (code: string) => () => ({ 'index.ts': code });

cases.push(
  { name: 'reference solution passes', questionId: 'sde/001-lru-cache', mode: 'run', files: () => readDir(join(c, 'sde/001-lru-cache/solution')), expect: (r) => (r.status === 'passed' && r.total > 0 ? null : 'expected passed') },
  { name: 'starter fails', questionId: 'sde/001-lru-cache', mode: 'run', files: () => readDir(join(c, 'sde/001-lru-cache/src')), expect: (r) => (r.status === 'failed' && r.passed === 0 ? null : 'expected all failing') },
  { name: 'bug-squash buggy code fails checks', questionId: 'bug-squash/01-payments-ledger', mode: 'check', files: () => readDir(join(c, 'bug-squash/01-payments-ledger/src')), expect: (r) => (r.status === 'failed' && r.levels.some((l) => l.level === 'Checks') ? null : 'expected failed with Checks level') },
  { name: 'bug-squash fixed code passes checks', questionId: 'bug-squash/01-payments-ledger', mode: 'check', files: () => readDir(join(c, 'bug-squash/answers/01-payments-ledger/solution')), expect: (r) => (r.status === 'passed' ? null : 'expected passed') },
  { name: 'syntax error is reported', questionId: 'dsa/001-two-sum', mode: 'run', files: hostile('export function twoSum( {'), expect: (r) => (r.status === 'error' && r.error ? null : 'expected error') },
  { name: 'infinite loop times out', questionId: 'dsa/001-two-sum', mode: 'run', files: hostile('while (true) {}\nexport const x = 1;'), expect: (r) => (r.status === 'timeout' || (r.status === 'error' && /timed out|timeout/i.test(r.error ?? '')) ? null : `expected timeout, got ${r.status}`) },
  { name: 'network is blocked', questionId: 'dsa/001-two-sum', mode: 'run', files: hostile("const r = await fetch('http://example.com').then(() => 'NETWORK_OPEN', (e) => 'NETWORK_BLOCKED ' + e.cause?.code);\nconsole.log(r);\nexport function twoSum() { return [] }"), expect: (r) => (r.stdout.includes('NETWORK_BLOCKED') && !r.stdout.includes('NETWORK_OPEN') ? null : `network not blocked: ${r.stdout.slice(0, 200)}`) },
  { name: 'root filesystem is read-only', questionId: 'dsa/001-two-sum', mode: 'run', files: hostile("import { writeFileSync } from 'node:fs';\nlet m = 'RO_OK';\ntry { writeFileSync('/bank/x', '1'); m = 'RO_BROKEN'; } catch {}\ntry { writeFileSync('/etc/x', '1'); m = 'RO_BROKEN'; } catch {}\nconsole.log(m);\nexport function twoSum() { return [] }"), expect: (r) => (r.stdout.includes('RO_OK') ? null : `fs writable: ${r.stdout.slice(0, 200)}`) },
  { name: 'runs as non-root', questionId: 'dsa/001-two-sum', mode: 'run', files: hostile("console.log('UID=' + process.getuid?.());\nexport function twoSum() { return [] }"), expect: (r) => (/UID=(?!0\b)\d+/.test(r.stdout) ? null : `uid: ${r.stdout.slice(0, 200)}`) },
  { name: 'memory bomb is contained', questionId: 'dsa/001-two-sum', mode: 'run', files: hostile('const a: string[] = []; while (true) a.push("x".repeat(1e6));\nexport const x = 1;'), expect: (r) => (r.status === 'error' || r.status === 'timeout' ? null : `expected error, got ${r.status}`) },
  { name: 'fork bomb is contained', questionId: 'dsa/001-two-sum', mode: 'run', files: hostile("import { spawn } from 'node:child_process';\nlet n = 0; try { for (let i = 0; i < 1000; i++) { spawn('sleep', ['5']); n++; } } catch {}\nconsole.log('SPAWNED=' + n);\nexport function twoSum() { return [] }"), expect: (r) => (r.status !== 'passed' ? null : 'unexpected pass') },
  { name: 'large 450 KB payload arrives intact', questionId: 'sde/001-lru-cache', mode: 'run', files: () => { const f = readDir(join(c, 'sde/001-lru-cache/solution')); f['index.ts'] = f['index.ts'] + '\n// ' + 'x'.repeat(450_000) + '\n'; return f; }, expect: (r) => (r.status === 'passed' ? null : 'expected passed') },
  { name: 'community question with inline tests', questionId: 'dsa/u-sum-it', mode: 'run', files: () => ({ 'index.ts': 'export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);' }), expect: (r) => (r.status === 'passed' && r.total === 1 ? null : `expected 1 pass, got ${r.status} ${r.total}`) },
  { name: 'unknown question rejected', questionId: 'sde/../../etc', mode: 'run', files: hostile('export {}'), expect: (r) => (r.status === 'error' ? null : 'expected error') },
);

await ensureImage();
let failures = 0;
const only = process.argv[2];
for (const t of cases) {
  if (only && !t.name.includes(only)) continue;
  const t0 = Date.now();
  const inline = t.questionId.includes('/u-')
    ? { tests: { 'index.test.ts': "import { it, expect } from 'vitest';\nimport { sum } from '../src/index';\ndescribe('L1 · sums', () => { it('adds', () => expect(sum([1, 2, 3])).toBe(6)); });\nimport { describe } from 'vitest';" } }
    : {};
  const r = await runInSandbox({ questionId: t.questionId, mode: t.mode, files: t.files(), ...inline });
  const problem = t.expect(r);
  const ms = Date.now() - t0;
  if (problem) failures++;
  console.log(`${problem ? '✗' : '✓'} ${t.name.padEnd(40)} ${r.status.padEnd(8)} ${String(r.passed).padStart(2)}/${String(r.total).padEnd(3)} ${ms} ms${problem ? `  <- ${problem}\n    error: ${(r.error ?? '').slice(0, 300)}\n    stdout: ${r.stdout.slice(0, 300)}` : ''}`);
}
console.log(failures ? `\n${failures} sandbox check(s) failed` : '\nAll sandbox checks passed');
process.exit(failures ? 1 : 0);
