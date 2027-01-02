// Runs every question's reference solution in one language through its TypeScript tests and summarizes.
//   node check-all.mjs <track-dir> <lang> [filter] [--jobs 4] [--docker image] [--out report.json]
// Local mode uses this machine's python3/javac/g++; --docker runs each question inside the sandbox image
// (uses the image's /runner/bridge runtime and /bank/node_modules).
import { readdirSync, existsSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname, basename } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const track = resolve(argv[0]);
const lang = argv[1];
const filter = argv[2] && !argv[2].startsWith('--') ? argv[2] : '';
const jobs = Number(opt('--jobs', 4));
const image = opt('--docker', null);
const out = opt('--out', null);
const FILE = { python: 'solution.py', java: 'Solution.java', cpp: 'solution.cpp', js: 'index.js' };
const repo = resolve(track, '..');

const qs = readdirSync(track)
  .filter((d) => /^\d/.test(d) && d.includes(filter) && existsSync(join(track, d, 'solutions', lang, FILE[lang])))
  .sort();

function runOne(q) {
  return new Promise((res) => {
    const qdir = join(track, q);
    const sol = join(qdir, 'solutions', lang, FILE[lang]);
    let cmd;
    let args;
    if (image) {
      const rel = (p) => '/repo/' + p.slice(repo.length + 1);
      cmd = 'docker';
      args = ['run', '--rm', '--network', 'none', '-m', '1g', '-e', 'QB_NODE_MODULES=/bank/node_modules', '-e', 'QB_RUNTIME=/runner/bridge', '-v', `${repo}:/repo:ro`, '--entrypoint', 'node', image, rel(join(here, 'run-local.mjs')), rel(qdir), lang, rel(sol)];
    } else {
      cmd = process.execPath;
      args = [join(here, 'run-local.mjs'), qdir, lang, sol];
    }
    const t0 = Date.now();
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NO_COLOR: '1' }, detached: true });
    let text = '';
    p.stdout.on('data', (d) => (text += d));
    p.stderr.on('data', (d) => (text += d));
    const limit = Number(opt('--timeout', 300)) * 1000;
    const kill = setTimeout(() => {
      try {
        process.kill(-p.pid, 'SIGKILL'); // the whole group: vitest workers and the native program too
      } catch {}
    }, limit);
    p.on('close', (code) => {
      clearTimeout(kill);
      const m = /Tests\s+(?:(\d+) failed \| )?(\d+) passed(?: \| (\d+) skipped)? \((\d+)\)/.exec(text) ?? /Tests\s+(\d+) failed \((\d+)\)/.exec(text);
      let passed = 0;
      let failed = 0;
      let total = 0;
      if (m && m.length === 5) {
        failed = Number(m[1] ?? 0);
        passed = Number(m[2]);
        total = Number(m[4]);
      } else if (m) {
        failed = Number(m[1]);
        total = Number(m[2]);
      }
      const failures = [...text.matchAll(/^\s*(?:×|FAIL)\s+(.*)$/gm)].map((x) => x[1].trim()).filter((x, i, a) => a.indexOf(x) === i).slice(0, 12);
      const errors = [...text.matchAll(/^(\w*Error: .*)$/gm)].map((x) => x[1].slice(0, 240)).filter((x, i, a) => a.indexOf(x) === i).slice(0, 6);
      const compile = !m ? text.trim().split('\n').slice(-12).join('\n') : null;
      res({ q, ok: code === 0 && failed === 0 && total > 0, passed, failed, total, ms: Date.now() - t0, failures, errors, compile });
    });
  });
}

const results = [];
let i = 0;
async function worker() {
  while (i < qs.length) {
    const q = qs[i++];
    const r = await runOne(q);
    results.push(r);
    console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${q}  ${r.passed}/${r.total}  ${(r.ms / 1000).toFixed(1)}s${r.ok ? '' : '  ' + (r.errors[0] ?? r.failures[0] ?? (r.compile ?? '').split('\n').slice(-2).join(' ')).slice(0, 160)}`);
  }
}
process.on('SIGINT', () => process.exit(130));
await Promise.all(Array.from({ length: Math.min(jobs, qs.length) }, worker));
results.sort((a, b) => a.q.localeCompare(b.q));
const okCount = results.filter((r) => r.ok).length;
console.log(`\n${basename(track)} ${lang}: ${okCount}/${results.length} pass`);
if (out) writeFileSync(out, JSON.stringify(results, null, 1));
