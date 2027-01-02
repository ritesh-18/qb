// Runs inside the sandbox container.
// argv:   base64 of {"questionId":"sde/001-lru-cache","mode":"run"|"check","files":{"index.ts":"..."}}
// stdout: logs, then one line  @@QB_RESULT@@{...SubmissionResult...}
import { spawn } from 'node:child_process';
import { cp, mkdir, readFile, rm, symlink, writeFile, stat } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';
import { prepare } from '/runner/bridge/prepare.mjs';

const BANK = '/bank';
const WORK = '/work/q';
const OUT = '/work/result.json';
const MARK = '@@QB_RESULT@@';
const MAX_STDOUT = 20_000;

function emit(result) {
  process.stdout.write(`\n${MARK}${JSON.stringify(result)}\n`);
}

function errorResult(message, stdout = '') {
  return { status: 'error', passed: 0, failed: 0, total: 0, levels: [], tests: [], durationMs: 0, error: message, stdout };
}

// The payload arrives as base64 chunks in argv (each well under Linux's 128 KB per-argument limit).
// argv is delivered atomically by Docker, unlike a hijacked stdin stream through Docker Desktop's proxy.
function readPayload() {
  return Buffer.from(process.argv.slice(2).join(''), 'base64').toString('utf8');
}

function cleanError(text) {
  // Strip ANSI colours and the noisy node_modules frames.
  return text
    .replace(/\u001b\[[0-9;]*m/g, '')
    .split('\n')
    .filter((l) => !l.includes('/node_modules/') && !l.includes('node:internal') && !l.includes('/runner/bridge/') && !l.startsWith('JSON report written'))
    .join('\n')
    .replaceAll('/work/q/native/', '')
    .replaceAll('/work/q/', '')
    .trim()
    .slice(0, 4000);
}

function levelOf(ancestors, file) {
  if (file.includes('/checks/')) return { level: 'Checks', title: 'Hidden checks' };
  const top = ancestors[0] ?? '';
  const m = /^(L\d)\b\s*[·:\-–—]?\s*(.*)$/.exec(top);
  if (m) return { level: m[1], title: m[2] || m[1] };
  return { level: 'Tests', title: 'Visible tests' };
}

async function main() {
  let input;
  let raw = "";
  try {
    raw = readPayload();
    input = JSON.parse(raw);
  } catch {
    return emit(errorResult(`Bad runner input (${raw.length} bytes)`));
  }
  const { questionId, mode, files, tests: inlineTests, checks: inlineChecks, level, bridge } = input ?? {};
  const language = input?.language ?? 'ts';
  if (!['ts', 'js', 'python', 'java', 'cpp'].includes(language)) return emit(errorResult(`Unknown language: ${language}`));
  if (level != null && !/^L[123]$/.test(level)) return emit(errorResult('Invalid level'));
  if (typeof questionId !== 'string' || !/^(sde|ai|dsa|bug-squash)\/[0-9a-z][0-9a-z-]*$/.test(questionId)) {
    return emit(errorResult('Unknown question'));
  }
  // Community questions bring their own tests; Git-bank questions use the copy baked into the image.
  const inline = inlineTests && typeof inlineTests === 'object';
  const qdir = join(BANK, questionId);
  if (!inline) {
    try {
      await stat(join(qdir, 'tests'));
    } catch {
      return emit(errorResult('This question has no tests in the sandbox image. Rebuild the image.'));
    }
  }

  // Lay out /work/q/{src,tests,checks}
  await rm(WORK, { recursive: true, force: true });
  const writeAll = async (dir, map) => {
    await mkdir(join(WORK, dir), { recursive: true });
    for (const [path, content] of Object.entries(map ?? {})) {
      const clean = normalize(path);
      if (clean.startsWith('..') || clean.startsWith('/') || !/^[A-Za-z0-9_\-./]+\.ts$/.test(clean) || typeof content !== 'string') {
        throw new Error(`Invalid file name: ${path}`);
      }
      const target = join(WORK, dir, clean);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, content);
    }
  };
  let testTimeoutMs = 10_000;
  try {
    if (language === 'ts') await writeAll('src', files);
    if (inline) {
      await writeAll('tests', inlineTests);
      if (mode === 'check' && inlineChecks) await writeAll('checks', inlineChecks);
    }
  } catch (e) {
    return emit(errorResult(e.message));
  }
  if (!inline) {
    await cp(join(qdir, 'tests'), join(WORK, 'tests'), { recursive: true });
    if (mode === 'check') {
      try {
        await cp(join(qdir, 'checks'), join(WORK, 'checks'), { recursive: true });
      } catch {
        /* no checks for this question */
      }
    }
  }
  if (language !== 'ts') {
    const starter = bridge?.starter;
    if (language !== 'js' && typeof starter !== 'string') return emit(errorResult('This question has no language bridge. Rebuild the content.'));
    let prep;
    try {
      prep = await prepare({ lang: language, files, spec: bridge, starter, workDir: WORK, runtimeDir: '/runner/bridge', tsPath: join(BANK, 'node_modules/typescript') });
    } catch (e) {
      return emit(errorResult(`Could not prepare your ${language} code: ${e?.message ?? e}`));
    }
    if (!prep.ok) return emit({ ...errorResult(prep.error), durationMs: prep.compileMs ?? 0 });
    testTimeoutMs = prep.testTimeoutMs;
  }
  await symlink(join(BANK, 'node_modules'), '/work/node_modules').catch(() => {});
  // Vite writes a temp file next to the config while loading it, so the config must live in a writable dir.
  await cp('/runner/vitest.config.mjs', join(WORK, 'vitest.config.mjs'));

  // A language that supports only some levels runs just those in a full run (the rest are TS/JS-only for now).
  let levelPattern = level ? `^${level}\\b` : null;
  if (!level && language !== 'ts' && language !== 'js' && bridge?.languages?.[language]?.levels) {
    const all = [...new Set(Object.values(bridge.levels ?? {}).flat())];
    const ok = bridge.languages[language].levels;
    if (all.some((l) => !ok.includes(l))) levelPattern = `^(${ok.join('|')})\\b`;
  }
  const started = Date.now();
  const child = spawn(
    process.execPath,
    [join(BANK, 'node_modules/vitest/vitest.mjs'), 'run', '--config', join(WORK, 'vitest.config.mjs'), '--configLoader', 'native', '--root', WORK, ...(levelPattern ? ['--testNamePattern', levelPattern] : [])],
    { env: { ...process.env, ...(language === 'python' || language === 'java' || language === 'cpp' ? { NODE_OPTIONS: '--max-old-space-size=640 --expose-gc' } : {}), QB_MODE: mode === 'check' ? 'check' : 'run', QB_TEST_TIMEOUT: String(testTimeoutMs), FORCE_COLOR: '0', NO_COLOR: '1', CI: '1' }, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let log = '';
  const take = (d) => {
    if (log.length < MAX_STDOUT) log += d.toString('utf8');
  };
  child.stdout.on('data', take);
  child.stderr.on('data', take);
  await new Promise((resolve) => child.on('close', resolve));
  const durationMs = Date.now() - started;
  const consoleOut = await readFile('/work/console.log', 'utf8').catch(() => '');
  const stdout = (consoleOut || cleanError(log)).slice(0, MAX_STDOUT);

  let report;
  try {
    report = JSON.parse(await readFile(OUT, 'utf8'));
  } catch {
    return emit({ ...errorResult('The test runner crashed before producing results.', stdout), durationMs });
  }

  const tests = [];
  const fileErrors = [];
  for (const file of report.testResults ?? []) {
    const fileName = String(file.name ?? '');
    if ((file.assertionResults ?? []).length === 0 && file.message) {
      fileErrors.push(cleanError(file.message));
    }
    for (const t of file.assertionResults ?? []) {
      const { level } = levelOf(t.ancestorTitles ?? [], fileName);
      const status = t.status === 'passed' ? 'passed' : t.status === 'failed' ? 'failed' : 'skipped';
      tests.push({
        name: [...(t.ancestorTitles ?? []).slice(1), t.title].join(' › '),
        level,
        status,
        durationMs: Math.round(t.duration ?? 0),
        error: status === 'failed' ? cleanError((t.failureMessages ?? []).join('\n')) || 'Failed' : null,
      });
    }
  }

  // Level summary, in order L1, L2, L3, Other, Checks
  const titles = new Map();
  for (const file of report.testResults ?? []) {
    for (const t of file.assertionResults ?? []) {
      const l = levelOf(t.ancestorTitles ?? [], String(file.name ?? ''));
      if (!titles.has(l.level)) titles.set(l.level, l.title);
    }
  }
  const order = (l) => (l === 'Checks' ? 99 : l === 'Tests' ? 50 : Number(l.slice(1)));
  const levels = [...titles.entries()]
    .sort((a, b) => order(a[0]) - order(b[0]))
    .map(([level, title]) => {
      const inLevel = tests.filter((t) => t.level === level && t.status !== 'skipped');
      return { level, title, passed: inLevel.filter((t) => t.status === 'passed').length, total: inLevel.length };
    })
    // With a level filter the other levels are all skipped: leave them out.
    .filter((l) => !levelPattern || l.total > 0);

  // A level run skips the other levels' tests on purpose: don't report them.
  if (levelPattern) for (let i = tests.length - 1; i >= 0; i--) if (tests[i].status === 'skipped' && !levelPattern.includes(tests[i].level)) tests.splice(i, 1);
  const passed = tests.filter((t) => t.status === 'passed').length;
  const failed = tests.filter((t) => t.status === 'failed').length;
  const total = passed + failed;
  const error = fileErrors.length ? fileErrors.join('\n\n') : null;
  const status = error ? 'error' : failed === 0 && total > 0 ? 'passed' : 'failed';
  emit({ status, passed, failed, total, levels, tests, durationMs, error, stdout });
}

main().catch((e) => emit(errorResult(`Runner error: ${e?.message ?? e}`)));
