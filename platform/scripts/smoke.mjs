// End-to-end smoke test against a running stack (API + worker + Postgres + Redis + Mailpit).
//   node scripts/smoke.mjs [baseUrl]        default http://localhost:4000
// Needs the seeded admin (npm run seed). Reads solutions from CONTENT_DIR (default: ../.. from here).
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = (process.argv[2] ?? process.env.SMOKE_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8026';
const CONTENT = process.env.CONTENT_DIR ?? join(dirname(fileURLToPath(import.meta.url)), '../..');
const ADMIN = { email: process.env.SEED_ADMIN_EMAIL ?? 'admin@qbank.local', password: process.env.SEED_ADMIN_PASSWORD ?? 'admin12345' };

let failures = 0;
const ok = (name) => console.log(`  ✓ ${name}`);
const bad = (name, detail) => {
  failures++;
  console.log(`  ✗ ${name}\n      ${String(detail).slice(0, 400)}`);
};
const check = (name, cond, detail = '') => (cond ? ok(name) : bad(name, detail));

class Client {
  cookie = '';
  async req(method, path, body, { csrf = true, raw = false } = {}) {
    const headers = { 'content-type': 'application/json', origin: 'http://localhost:5180' };
    if (csrf && method !== 'GET') headers['x-requested-with'] = 'qbank';
    if (this.cookie) headers.cookie = this.cookie;
    const res = await fetch(`${BASE}/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.getSetCookie?.() ?? [];
    for (const c of set) if (c.startsWith('qb_sid=')) this.cookie = c.split(';')[0];
    if (raw) return res;
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    return { status: res.status, json };
  }
  get = (p) => this.req('GET', p);
  post = (p, b) => this.req('POST', p, b ?? {});
  patch = (p, b) => this.req('PATCH', p, b);
  put = (p, b) => this.req('PUT', p, b);
  del = (p) => this.req('DELETE', p);
}

async function waitFor(client, id, ms = 60_000) {
  const t0 = Date.now();
  for (;;) {
    const { json } = await client.get(`/submissions/${id}`);
    if (json && !['queued', 'running'].includes(json.status)) return json;
    if (Date.now() - t0 > ms) return json;
    await new Promise((r) => setTimeout(r, 700));
  }
}

const read = (p) => readFileSync(join(CONTENT, p), 'utf8');
const tsToJs = (src) => {
  const ts = createRequire(import.meta.url)('typescript');
  return ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
};

async function aiChat(client, body) {
  const headers = { 'content-type': 'application/json', origin: 'http://localhost:5180', 'x-requested-with': 'qbank', cookie: client.cookie };
  const res = await fetch(`${BASE}/api/ai/chat`, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!res.headers.get('content-type')?.includes('text/event-stream')) return { status: res.status, json: await res.json().catch(() => null), events: [] };
  const text = await res.text();
  const events = text.split('\n\n').filter((c) => c.startsWith('data:')).map((c) => JSON.parse(c.slice(5)));
  return { status: res.status, events, text: events.filter((e) => e.type === 'delta').map((e) => e.text).join('') };
}

async function ivTurn(client, id, body) {
  const headers = { 'content-type': 'application/json', origin: 'http://localhost:5180', 'x-requested-with': 'qbank', cookie: client.cookie };
  const res = await fetch(`${BASE}/api/interviews/${id}/turn`, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!res.headers.get('content-type')?.includes('text/event-stream')) return { status: res.status, json: await res.json().catch(() => null), events: [] };
  const text = await res.text();
  const events = text.split('\n\n').filter((c) => c.startsWith('data:')).map((c) => JSON.parse(c.slice(5)));
  return { status: res.status, events, done: events.find((e) => e.type === 'done') };
}

async function main() {
  console.log(`Smoke test against ${BASE}\n`);

  console.log('Health and auth');
  const anon = new Client();
  check('health', (await anon.get('/health')).json?.ok === true);
  check('me is null when logged out', (await anon.get('/auth/me')).json?.user === null);
  check('protected route needs login', (await anon.get('/tracks')).status === 401);

  const admin = new Client();
  check('POST without CSRF header is blocked', (await admin.req('POST', '/auth/login', ADMIN, { csrf: false })).status === 403);
  check('wrong password rejected', (await admin.post('/auth/login', { ...ADMIN, password: 'nope-nope' })).status === 401);
  const login = await admin.post('/auth/login', ADMIN);
  check('admin logs in', login.status === 200 && login.json.user.role === 'admin', JSON.stringify(login.json));

  const inv = await admin.post('/admin/invites', { days: 3 });
  check('admin creates invite', inv.status === 201 && inv.json.link.includes(inv.json.code), JSON.stringify(inv.json));
  check('invite is valid', (await anon.get(`/auth/invite/${inv.json.code}`)).json?.valid === true);
  const mailed = await admin.post('/admin/invites', { email: `invitee+${Date.now()}@example.com`, days: 2, sendEmail: true, name: 'Riya', note: 'one problem a day' });
  check('invite can be emailed', mailed.status === 201 && mailed.json.emailedAt !== null, JSON.stringify(mailed.json));
  check('re-send invite email', (await admin.post(`/admin/invites/${mailed.json.id}/send`)).json?.ok === true);
  check('sendEmail needs an email', (await admin.post('/admin/invites', { sendEmail: true })).status === 400);
  check('bad invite is invalid', (await anon.get('/auth/invite/nope1234')).json?.valid === false);

  const email = `friend+${Date.now()}@example.com`;
  const user = new Client();
  check('signup without invite fails', (await user.post('/auth/signup', { name: 'X', email, password: 'password123', inviteCode: 'wrong123' })).status === 400);
  const signup = await user.post('/auth/signup', { name: 'Friend', email, password: 'password123', inviteCode: inv.json.code, timezone: 'Asia/Kolkata' });
  check('signup with invite works', signup.status === 201 && signup.json.user.email === email, JSON.stringify(signup.json));
  check('invite cannot be reused', (await new Client().post('/auth/signup', { name: 'Y', email: `y${email}`, password: 'password123', inviteCode: inv.json.code })).status === 400);
  check('me returns the new user', (await user.get('/auth/me')).json?.user?.email === email);
  check('non-admin blocked from admin', (await user.get('/admin/users')).status === 403);

  // Email verification through Mailpit
  try {
    await new Promise((r) => setTimeout(r, 500));
    const list = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json();
    const msg = list.messages?.[0];
    const full = msg ? await (await fetch(`${MAILPIT}/api/v1/message/${msg.ID}`)).json() : null;
    const token = /verify-email\?token=([A-Za-z0-9_-]+)/.exec(full?.Text ?? '')?.[1];
    check('verification email sent', Boolean(token), 'no email found in Mailpit');
    if (token) {
      check('email verifies', (await user.post('/auth/verify-email', { token })).status === 200);
      check('token is single-use', (await user.post('/auth/verify-email', { token })).status === 400);
      check('user is verified', (await user.get('/auth/me')).json.user.emailVerified === true);
    }
  } catch (e) {
    bad('mailpit reachable', e.message);
  }

  console.log('\nContent');
  const tracks = await user.get('/tracks');
  check('7 tracks', tracks.json?.tracks?.length === 7, JSON.stringify(tracks.json).slice(0, 200));
  const total = tracks.json.tracks.reduce((n, t) => n + t.total, 0);
  check(`track totals add up (${total})`, total >= 470);
  const list = await user.get('/questions?track=sde&section=Caching');
  check('filter by section', list.json.questions.length === 4 && list.json.questions[0].id === 'sde/001-lru-cache', JSON.stringify(list.json).slice(0, 200));
  check('search', (await user.get('/questions?q=lru')).json.questions.some((q) => q.id === 'sde/001-lru-cache'));
  const detail = await user.get('/questions/sde/001-lru-cache');
  check('question detail', detail.json.title === 'LRU Cache' && detail.json.starterFiles['index.ts'] && detail.json.testFiles['index.test.ts'] && detail.json.next?.id === 'sde/002-lfu-cache', JSON.stringify(detail.json).slice(0, 200));
  check('detail hides solution', !('solutionMd' in detail.json) && !('solutionFiles' in detail.json));
  const bug = await user.get('/questions/bug-squash/01-payments-ledger');
  check('bug-squash has several starter files and checks', Object.keys(bug.json.starterFiles).length > 1 && bug.json.hasChecks === true);
  check('reading question', (await user.get('/questions/puzzles/01-25-horses')).json.kind === 'reading');
  check('unknown question 404', (await user.get('/questions/sde/999-nope')).status === 404);

  console.log('\nRunning code');
  const starter = await user.post('/submissions', { questionId: 'sde/001-lru-cache', mode: 'run', files: detail.json.starterFiles });
  check('submission queued', starter.status === 201 && starter.json.status === 'queued', JSON.stringify(starter.json));
  const sr = await waitFor(user, starter.json.id);
  check('starter fails all tests', sr.status === 'failed' && sr.passed === 0 && sr.total === 17, JSON.stringify(sr).slice(0, 300));
  check('results grouped by level', sr.levels?.map((l) => l.level).join(',') === 'L1,L2,L3');
  const sol = await user.post('/submissions', { questionId: 'sde/001-lru-cache', mode: 'run', files: { 'index.ts': read('sde/001-lru-cache/solution/index.ts') } });
  const so = await waitFor(user, sol.json.id);
  check('reference solution passes', so.status === 'passed' && so.passed === 17, JSON.stringify(so).slice(0, 300));
  const prog = (await user.get('/questions/sde/001-lru-cache')).json.progress;
  check('progress marked solved with draft saved', prog.status === 'solved' && prog.bestPassed === 17 && prog.draftFiles, JSON.stringify(prog).slice(0, 200));

  const bugFiles = {};
  for (const f of Object.keys(bug.json.starterFiles)) bugFiles[f] = read(`bug-squash/answers/01-payments-ledger/solution/${f}`);
  const chk = await waitFor(user, (await user.post('/submissions', { questionId: 'bug-squash/01-payments-ledger', mode: 'check', files: bugFiles })).json.id);
  check('bug-squash hidden checks pass with fixed code', chk.status === 'passed' && chk.levels.some((l) => l.level === 'Checks'), JSON.stringify(chk).slice(0, 300));
  // Level mode (DSA): each level runs on its own; the question is solved once every level has passed.
  const twoSumSol = { 'index.ts': read('dsa/003-valid-anagram/solution/index.ts') };
  const lv = {};
  for (const level of ['L1', 'L2', 'L3']) {
    lv[level] = await waitFor(user, (await user.post('/submissions', { questionId: 'dsa/003-valid-anagram', mode: 'run', files: twoSumSol, level })).json.id);
  }
  check('level run executes only that level', lv.L2.status === 'passed' && lv.L2.levels.length === 1 && lv.L2.levels[0].level === 'L2' && lv.L2.tests.every((t) => t.level === 'L2'), JSON.stringify(lv.L2).slice(0, 300));
  const lvProg = (await user.get('/questions/dsa/003-valid-anagram')).json.progress;
  check('all levels passed separately -> solved', lvProg.status === 'solved' && lvProg.levels.length === 3, JSON.stringify(lvProg).slice(0, 300));
  check('unknown level rejected', (await user.post('/submissions', { questionId: 'sde/001-lru-cache', mode: 'run', files: twoSumSol, level: 'L2' })).status === 400);
  check('reading question rejects runs', (await user.post('/submissions', { questionId: 'puzzles/01-25-horses', mode: 'run', files: { 'index.ts': 'x' } })).status === 400);
  check('path traversal in file names rejected', (await user.post('/submissions', { questionId: 'dsa/001-two-sum', mode: 'run', files: { '../x.ts': 'x' } })).status === 400);
  check('history lists submissions', (await user.get('/submissions?questionId=sde/001-lru-cache')).json.submissions.length === 2);

  console.log('\nLanguages');
  check('detail lists languages (TypeScript first)', Array.isArray(detail.json.languages) && detail.json.languages[0] === 'ts' && typeof detail.json.langStarters === 'object' && typeof detail.json.langLevels === 'object' && typeof detail.json.progress.langDrafts === 'object', JSON.stringify({ languages: detail.json.languages, langLevels: detail.json.langLevels }));
  check('detail never exposes hidden checks or other-language solutions', !('checkFiles' in bug.json) && !('langSolutions' in bug.json) && !('bridge' in bug.json));
  check('submission stores and returns its language', starter.json.language === 'ts' && so.language === 'ts', JSON.stringify({ a: starter.json.language, b: so.language }));
  check('history items carry the language', (await user.get('/submissions?questionId=sde/001-lru-cache')).json.submissions.every((s) => s.language === 'ts'));
  check('preferred language remembered after a run', (await user.get('/auth/me')).json.user.preferredLanguage === 'ts' && (await user.get('/questions/sde/002-lfu-cache')).json.preferredLanguage === 'ts');
  const noLang = detail.json.languages.includes('python') ? null : await user.post('/submissions', { questionId: 'sde/001-lru-cache', mode: 'run', files: { 'solution.py': 'pass' }, language: 'python' });
  check('unsupported language for the question -> 400', !noLang || (noLang.status === 400 && /Python/.test(noLang.json?.message ?? '')), JSON.stringify(noLang?.json));
  check('unknown language -> 400', (await user.post('/submissions', { questionId: 'sde/001-lru-cache', mode: 'run', files: { 'index.ts': 'x' }, language: 'ruby' })).status === 400);
  const wrongName = await user.post('/submissions', { questionId: 'sde/001-lru-cache', mode: 'run', files: { 'index.py': 'x' }, language: 'ts' });
  check('file names must match the language -> 400', wrongName.status === 400 && /TypeScript/.test(wrongName.json?.message ?? ''), JSON.stringify(wrongName.json));
  const pyDraft = detail.json.languages.includes('python') ? null : await user.put('/questions/sde/001-lru-cache/draft', { files: { 'solution.py': 'pass' }, language: 'python' });
  check('draft in an unsupported language -> 400', !pyDraft || pyDraft.status === 400, JSON.stringify(pyDraft?.json));
  const solPy = await user.get('/questions/sde/002-lfu-cache/solution?language=python');
  check('solution in a missing language falls back to TypeScript', solPy.status === 200 && solPy.json.language === 'ts' && solPy.json.fallback === true && Object.keys(solPy.json.solutionFiles).length > 0, JSON.stringify(solPy.json).slice(0, 200));
  const solTs = await user.get('/questions/sde/002-lfu-cache/solution');
  check('solution defaults to TypeScript', solTs.json?.language === 'ts' && solTs.json.fallback === false);
  // Questions with bridge.json (dsa/ai): whatever the content says must be consistent.
  const multi = (await user.get('/questions/dsa/001-two-sum')).json;
  const consistent = multi.languages.every((l) => l === 'ts' || (multi.langStarters[l] && Object.keys(multi.langStarters[l]).length === 1)) && Object.keys(multi.langLevels).every((l) => multi.languages.includes(l));
  check(`dsa/001 languages consistent (${multi.languages.join(', ')})`, consistent, JSON.stringify({ languages: multi.languages, langLevels: multi.langLevels, starters: Object.keys(multi.langStarters) }));
  const unsupportedLevel = multi.languages.find((l) => l !== 'ts' && multi.langLevels[l] && multi.langLevels[l].length < 3);
  if (unsupportedLevel) {
    const lvl = ['L1', 'L2', 'L3'].find((x) => !multi.langLevels[unsupportedLevel].includes(x));
    const starterFile = Object.keys(multi.langStarters[unsupportedLevel])[0];
    const r = await user.post('/submissions', { questionId: 'dsa/001-two-sum', mode: 'run', files: { [starterFile]: 'x' }, language: unsupportedLevel, level: lvl });
    check(`level ${lvl} unsupported in ${unsupportedLevel} -> 400`, r.status === 400, JSON.stringify(r.json));
  }
  // Real runs through the language bridge: the reference solution in each language must pass the TS tests.
  const SOL = { js: null, python: 'solutions/python/solution.py', java: 'solutions/java/Solution.java', cpp: 'solutions/cpp/solution.cpp' };
  const bridged = multi.languages.filter((l) => l !== 'ts' && existsSync(join(CONTENT, 'dsa/001-two-sum', SOL[l] ?? 'starters/index.js')));
  for (const lang of bridged) {
    const file = Object.keys(multi.langStarters[lang])[0];
    const code = lang === 'js' ? tsToJs(read('dsa/001-two-sum/solution/index.ts')) : read(`dsa/001-two-sum/${SOL[lang]}`);
    const sub = await admin.post('/submissions', { questionId: 'dsa/001-two-sum', mode: 'run', files: { [file]: code }, language: lang });
    const res = sub.status === 201 ? await waitFor(admin, sub.json.id, 180_000) : sub.json;
    check(`${lang}: reference solution passes through the bridge (${res?.passed}/${res?.total})`, res?.status === 'passed' && res.language === lang, JSON.stringify({ status: res?.status, error: res?.error?.slice?.(0, 300), tests: res?.tests?.filter((t) => t.status === 'failed').slice(0, 2) }));
  }
  const pyBroken = await admin.post('/submissions', { questionId: 'dsa/001-two-sum', mode: 'run', files: { 'solution.py': 'def two_sum(nums, target)\n    return None\n' }, language: 'python' });
  const pyErr = await waitFor(admin, pyBroken.json.id, 120_000);
  check('python: a syntax error is reported clearly', pyErr?.status === 'error' && /SyntaxError/.test(pyErr.error ?? ''), JSON.stringify({ status: pyErr?.status, error: pyErr?.error?.slice?.(0, 200) }));

  console.log('\nAI assistant (mock provider)');
  const ai = (await user.get('/ai/status')).json;
  if (!ai?.enabled) {
    console.log('  - skipped: set AI_PROVIDER=mock in .env to test the assistant');
  } else {
    const hint = await aiChat(user, { mode: 'hint', questionId: 'sde/001-lru-cache', hintStep: 1 });
    check('hint streams start, deltas and done', hint.events[0]?.type === 'start' && hint.events.some((e) => e.type === 'delta') && hint.events.at(-1)?.type === 'done', JSON.stringify(hint.events.slice(-1)));
    check('hint is about the question', /LRU Cache/.test(hint.text), hint.text.slice(0, 120));
    check('hint counted on progress', (await user.get('/questions/sde/001-lru-cache')).json.progress.hintsUsed === 1);
    const dbg = await aiChat(user, { mode: 'debug', submissionId: starter.json.id });
    check('why-failing on a failed run', dbg.events.at(-1)?.type === 'done' && /debug/.test(dbg.text), JSON.stringify(dbg.events.at(-1)).slice(0, 200));
    check('review refused for a failed run', (await aiChat(user, { mode: 'review', submissionId: starter.json.id })).status === 400);
    const rev = await aiChat(user, { mode: 'review', submissionId: sol.json.id });
    check('review on a passing run', rev.events.at(-1)?.type === 'done' && /review/.test(rev.text));
    check('chat needs a message', (await aiChat(user, { mode: 'chat', message: '' })).status === 400);
    const gen = await aiChat(user, { mode: 'chat', message: 'What is a heap?' });
    check('general study chat', gen.events.at(-1)?.type === 'done');
    const th = (await user.get('/ai/thread?questionId=sde/001-lru-cache')).json;
    check('conversation saved per question', th.messages.length === 6 && th.messages[0].role === 'user', `${th.messages.length} messages`);
    check('status counts usage', (await user.get('/ai/status')).json.usedToday === 4);
    check('other users cannot use your run', (await aiChat(admin, { mode: 'debug', submissionId: starter.json.id })).status === 404);
    check('usage report is admin-only', (await user.get('/ai/usage')).status === 403 && (await admin.get('/ai/usage')).json.users.some((u) => u.email === email));
    check('clear conversation', (await user.del('/ai/thread?questionId=sde/001-lru-cache')).status === 200 && (await user.get('/ai/thread?questionId=sde/001-lru-cache')).json.messages.length === 0);
    check('oversized message rejected', (await aiChat(user, { mode: 'chat', message: 'x'.repeat(5000) })).status === 400);
  }

  console.log('\nMock interviews (mock provider)');
  if (!ai?.enabled) {
    console.log('  - skipped: set AI_PROVIDER=mock in .env to test interviews');
  } else {
    // Clean slate for the settings checks (a previous run may have changed them).
    await admin.post('/interviews/settings/reset');
    const ivCfg = (await user.get('/interviews/config')).json;
    check('interview config', ivCfg?.enabled === true && ivCfg.kinds.length === 4 && ivCfg.kinds.includes('custom') && ivCfg.durations.includes(15), JSON.stringify(ivCfg));
    check('length must be one offered', (await user.post('/interviews', { kind: 'coding', questionId: 'dsa/001-two-sum', durationMin: 17 })).status === 400);
    check('question must fit the round', (await user.post('/interviews', { kind: 'coding', questionId: 'puzzles/01-25-horses', durationMin: 15 })).status === 400);
    const iv = await user.post('/interviews', { kind: 'coding', questionId: 'dsa/001-two-sum', durationMin: 15, voice: true });
    check('start coding interview', iv.status === 201 && iv.json.status === 'active' && iv.json.questionSlug === '001-two-sum' && iv.json.turns.length === 0, JSON.stringify(iv.json).slice(0, 200));
    check('coding interview records its language (ts by default)', iv.json.language === 'ts', JSON.stringify(iv.json.language));
    const open = await ivTurn(user, iv.json.id, { message: '' });
    check('interviewer opens (streamed)', open.events[0]?.type === 'start' && open.events.some((e) => e.type === 'delta') && /Maya/.test(open.done?.turn.content ?? ''), JSON.stringify(open.events.at(-1)).slice(0, 200));
    check('empty answer rejected after the opening', (await ivTurn(user, iv.json.id, { message: '' })).status === 400);
    const a1 = await ivTurn(user, iv.json.id, { message: 'Can I assume exactly one answer exists?', files: { 'index.ts': 'export function twoSum() {}' }, run: 'status: failed, 0/17 tests passed' });
    check('candidate answer saved + reply', a1.events[0]?.candidate?.role === 'candidate' && a1.done?.turn.role === 'interviewer', JSON.stringify(a1.events[0]).slice(0, 200));
    await ivTurn(user, iv.json.id, { message: 'I would use a hash map from value to index: one pass, O(n) time and space.' });
    const got = (await user.get(`/interviews/${iv.json.id}`)).json;
    check('transcript has 5 turns in order', got.turns.length === 5 && got.turns.map((t) => t.role[0]).join('') === 'icici', got.turns.map((t) => t.role).join(','));
    check('other users cannot open it', (await admin.get(`/interviews/${iv.json.id}`)).status === 403);
    const ended = await user.post(`/interviews/${iv.json.id}/end`, { files: { 'index.ts': '// final' } });
    check('end writes a scorecard', ended.json?.status === 'completed' && ended.json.report?.verdict === 'lean_hire' && ended.json.report.dimensions.length >= 1, JSON.stringify(ended.json?.report).slice(0, 200));
    check('no turns after the end', (await ivTurn(user, iv.json.id, { message: 'hello?' })).status === 400);
    check('history lists it with the verdict', (await user.get('/interviews')).json.some((x) => x.id === iv.json.id && x.verdict === 'lean_hire' && x.turns === 5));
    const short = await user.post('/interviews', { kind: 'behavioral', durationMin: 15, voice: false });
    check('random behavioural question picked', short.status === 201 && short.json.track === 'behavioral', JSON.stringify(short.json).slice(0, 150));
    await ivTurn(user, short.json.id, { message: '' });
    const ab = await user.post(`/interviews/${short.json.id}/end`, {});
    check('too short to score -> not scored', ab.json?.status === 'abandoned' && ab.json.report === null);
    // Admin settings
    check('settings are admin-only', (await user.get('/interviews/settings')).status === 403 && (await user.put('/interviews/settings', ivCfg)).status === 403);
    const st = (await admin.get('/interviews/settings')).json;
    check('admin reads settings + defaults', st?.value?.dailyLimit >= 1 && st.defaults?.interviewerNames?.coding === 'Maya');
    check('invalid settings rejected', (await admin.put('/interviews/settings', { ...st.value, durations: [20, 40], defaultDuration: 30 })).status === 400);
    const saved = await admin.put('/interviews/settings', { ...st.value, dailyLimit: 2, interviewerNames: { ...st.value.interviewerNames, coding: 'Sam' } });
    check('admin saves settings', saved.status === 200 && saved.json.value.dailyLimit === 2);
    const c2 = (await user.get('/interviews/config')).json;
    check('settings apply without a restart', c2.dailyLimit === 2 && c2.interviewerNames.coding === 'Sam' && c2.usedToday === 2);
    check('daily interview limit enforced', (await user.post('/interviews', { kind: 'coding', durationMin: 15 })).status === 429);
    check('reset to defaults', (await admin.post('/interviews/settings/reset')).json?.value?.dailyLimit === st.defaults.dailyLimit);
    // Custom interview from a resume + job description (the mock model returns canned parses)
    const resumeText = 'Asha K, asha@example.com, +91 98765 43210. Backend engineer, 4 years. Acme Pay: built a ledger in Node.js and PostgreSQL handling 2M transactions a day. Skills: TypeScript, Node.js, PostgreSQL, Redis, AWS.';
    const cv = await user.post('/interviews/docs', { kind: 'resume', name: 'My resume', text: resumeText });
    check('resume parsed + contact details removed', cv.status === 201 && cv.json.parsed.skills.includes('Node.js') && cv.json.redactions === 2, JSON.stringify(cv.json).slice(0, 200));
    const jd = await user.post('/interviews/docs', { kind: 'jd', name: 'Senior Backend', text: 'Senior Backend Engineer at Example Corp. Must have Node.js, PostgreSQL, Kafka and system design experience. You will design event-driven services.' });
    check('job description parsed', jd.status === 201 && jd.json.parsed.title.includes('Senior Backend'));
    check('documents listed, newest first', (await user.get('/interviews/docs')).json.map((d) => d.kind).join() === 'jd,resume');
    const mt = (await user.get(`/interviews/docs/match?resumeId=${cv.json.id}&jdId=${jd.json.id}`)).json;
    check('resume vs JD match', mt.matched.includes('Node.js') && mt.gaps.includes('Kafka'), JSON.stringify(mt));
    check('other users cannot use your resume', (await admin.get(`/interviews/docs/match?resumeId=${cv.json.id}&jdId=${jd.json.id}`)).status === 403);
    check('custom interview needs a resume', (await user.post('/interviews', { kind: 'custom', durationMin: 15 })).status === 400);
    await admin.post('/interviews/settings/reset');
    const civ = await user.post('/interviews', { kind: 'custom', durationMin: 15, resumeId: cv.json.id, jdId: jd.json.id, voice: false });
    check('custom interview starts from the brief', civ.status === 201 && civ.json.brief?.jd?.title.includes('Senior Backend') && civ.json.questionId === null && !('resumeText' in civ.json.brief), JSON.stringify(civ.json).slice(0, 220));
    const copen = await ivTurn(user, civ.json.id, { message: '' });
    check('custom interviewer opens', copen.done?.turn.role === 'interviewer');
    check('delete a document', (await user.del(`/interviews/docs/${jd.json.id}`)).status === 200 && (await user.get('/interviews/docs')).json.length === 1);
    check('the interview keeps its brief after the JD is deleted', (await user.get(`/interviews/${civ.json.id}`)).json.brief?.jd?.title.includes('Senior Backend'));
    // Speech (SPEECH_PROVIDER=mock on the API gives canned audio and text)
    const ttsRes = await fetch(`${BASE}/api/interviews/speech/tts`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:5180', 'x-requested-with': 'qbank', cookie: user.cookie }, body: JSON.stringify({ text: 'Hello there.', voice: 'af_heart' }) });
    const ttsBuf = Buffer.from(await ttsRes.arrayBuffer());
    check('speech: tts returns audio', ttsRes.status === 201 && /audio\//.test(ttsRes.headers.get('content-type') ?? '') && ttsBuf.length > 44 && ['kokoro', 'polly', 'mock'].includes(ttsRes.headers.get('x-speech-engine')), `${ttsRes.status} ${ttsRes.headers.get('content-type')}`);
    check('speech: tts rejects empty text', (await user.post('/interviews/speech/tts', { text: '' })).status === 400);
    const pcm = Buffer.alloc(16000 * 2); // one second of silence, 16 kHz mono
    const hdr = Buffer.alloc(44); hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + pcm.length, 4); hdr.write('WAVE', 8); hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(1, 22); hdr.writeUInt32LE(16000, 24); hdr.writeUInt32LE(32000, 28); hdr.writeUInt16LE(2, 32); hdr.writeUInt16LE(16, 34); hdr.write('data', 36); hdr.writeUInt32LE(pcm.length, 40);
    const sttRes = await fetch(`${BASE}/api/interviews/speech/stt`, { method: 'POST', headers: { 'content-type': 'audio/wav', origin: 'http://localhost:5180', 'x-requested-with': 'qbank', cookie: user.cookie }, body: Buffer.concat([hdr, pcm]) });
    const sttJson = await sttRes.json().catch(() => null);
    check('speech: stt returns text', sttRes.status === 201 && typeof sttJson?.text === 'string' && ['whisper', 'transcribe', 'mock'].includes(sttJson.engine), JSON.stringify(sttJson));
    check('speech: stt needs audio', (await user.post('/interviews/speech/stt', {})).status === 400);
    check('speech: health is admin-only', (await user.get('/interviews/admin/speech')).status === 403 && (await admin.get('/interviews/admin/speech')).json?.provider === 'auto');
    check('delete an interview', (await user.del(`/interviews/${short.json.id}`)).status === 200 && (await user.get(`/interviews/${short.json.id}`)).status === 404);
  }

  console.log('\nProgress, drafts, reading');
  check('save draft', (await user.put('/questions/dsa/001-two-sum/draft', { files: { 'index.ts': '// mine' } })).status === 200);
  check('draft restored', (await user.get('/questions/dsa/001-two-sum')).json.progress.draftFiles['index.ts'] === '// mine');
  check('bookmark + notes', (await user.patch('/questions/dsa/001-two-sum/progress', { bookmarked: true, notes: 'hash map' })).json.bookmarked === true);
  check('bookmarked filter', (await user.get('/questions?bookmarked=1')).json.questions.some((q) => q.id === 'dsa/001-two-sum'));
  check('cannot hand-mark code question solved', (await user.patch('/questions/dsa/001-two-sum/progress', { status: 'solved' })).status === 403);
  check('mark reading question done', (await user.patch('/questions/puzzles/01-25-horses/progress', { status: 'solved' })).json.status === 'solved');
  const solution = await user.get('/questions/sde/001-lru-cache/solution');
  check('reveal solution', solution.json.solutionMd.length > 100 && solution.json.solutionFiles['index.ts']);

  console.log('\nDashboard and leaderboard');
  const dash = (await user.get('/stats/dashboard')).json;
  check('dashboard solved count', dash.solvedTotal === 4, JSON.stringify({ solved: dash.solvedTotal, attempted: dash.attemptedTotal }));
  check('streak is 1 today', dash.streak === 1 && dash.heatmap.length === 365 && dash.heatmap.at(-1).count > 0, JSON.stringify({ streak: dash.streak, last: dash.heatmap.at(-1) }));
  check('runs today', dash.runsToday >= 3);
  check('continue card points at unsolved question', dash.continue?.id === 'dsa/001-two-sum', JSON.stringify(dash.continue));
  const lb = (await user.get('/leaderboard')).json.entries;
  check('leaderboard includes me', lb.some((e) => e.isMe && e.solved === 4), JSON.stringify(lb).slice(0, 300));

  console.log('\nTodos, reminders and notifications');
  const soon = new Date(Date.now() + 2500).toISOString();
  const todo = await user.post('/todos', { title: 'Revise LRU', dueAt: new Date(Date.now() + 3600_000).toISOString(), remindAt: soon, questionId: 'sde/001-lru-cache', repeat: 'daily', color: 'green' });
  check('create todo', todo.status === 201 && todo.json.questionTitle === 'LRU Cache', JSON.stringify(todo.json));
  const range = `/todos?from=${new Date(Date.now() - 86_400_000).toISOString()}&to=${new Date(Date.now() + 3 * 86_400_000).toISOString()}`;
  check('list todos', (await user.get(range)).json.todos.length === 1);
  await new Promise((r) => setTimeout(r, 5000));
  const notes = (await user.get('/notifications')).json;
  check('reminder fired as in-app notification', notes.notifications.some((n) => n.type === 'todo_reminder' && n.title.includes('Revise LRU')), JSON.stringify(notes).slice(0, 300));
  check('unread count', notes.unread >= 1);
  check('mark all read', (await user.post('/notifications/read-all')).status === 200 && (await user.get('/notifications')).json.unread === 0);
  const done = await user.patch(`/todos/${todo.json.id}`, { done: true });
  check('complete repeating todo', done.json.doneAt !== null);
  check('next occurrence created', (await user.get(range)).json.todos.length === 2);
  check('delete todo', (await user.del(`/todos/${todo.json.id}`)).status === 200);
  const plan = await user.post('/todos/study-plan', { startDate: new Date().toISOString().slice(0, 10), remindHour: null });
  check('12-week study plan', plan.json.created >= 60, JSON.stringify(plan.json));

  console.log('\nLive stream (SSE)');
  const ctrl = new AbortController();
  const streamRes = await fetch(`${BASE}/api/stream`, { headers: { cookie: user.cookie }, signal: ctrl.signal });
  check('stream opens', streamRes.status === 200 && streamRes.headers.get('content-type')?.includes('text/event-stream'));
  const seen = [];
  const reading = (async () => {
    const dec = new TextDecoder();
    try {
      for await (const chunk of streamRes.body) for (const line of dec.decode(chunk).split('\n')) if (line.startsWith('data:')) seen.push(JSON.parse(line.slice(5)));
    } catch {}
  })();
  const live = await user.post('/submissions', { questionId: 'dsa/001-two-sum', mode: 'run', files: { 'index.ts': read('dsa/001-two-sum/solution/index.ts') } });
  await waitFor(user, live.json.id);
  await new Promise((r) => setTimeout(r, 500));
  ctrl.abort();
  await reading;
  check('stream pushed running and final submission events', seen.some((e) => e.type === 'submission' && e.submission.status === 'running') && seen.some((e) => e.type === 'submission' && e.submission.status === 'passed'), JSON.stringify(seen.map((e) => e.submission?.status ?? e.type)));

  console.log('\nAuthoring (community questions)');
  const tpl = (await user.get('/authoring/template')).json;
  const created = await user.post('/authoring/questions', {
    track: 'dsa',
    title: 'Sum of an array',
    topic: 'warm-up',
    readme: tpl.readme,
    starterFiles: { 'index.ts': tpl.starter },
    testFiles: { 'index.test.ts': tpl.tests },
    solutionFiles: { 'index.ts': tpl.solution },
    solutionMd: tpl.solutionMd,
  });
  check('create draft question', created.status === 201 && created.json.status === 'draft' && created.json.id.startsWith('dsa/u-sum-of-an-array'), JSON.stringify(created.json).slice(0, 300));
  const qpath = `/authoring/questions/${created.json.id}`;
  check('publish blocked before verify', (await user.post(`${qpath}/publish`)).status === 400);
  check('draft hidden from others', (await admin.get(`/questions/${created.json.id}`)).status === 200 && (await new Client().get(`/questions/${created.json.id}`)).status === 401);
  const ver = await user.post(`${qpath}/verify`);
  check('verify: solution passes, starter fails', ver.json.ok === true && ver.json.solution.status === 'passed' && ver.json.starter.status !== 'passed', JSON.stringify(ver.json).slice(0, 400));
  const pub = await user.post(`${qpath}/publish`);
  check('publish', pub.json.status === 'published');
  const inTrack = (await admin.get('/questions?track=dsa&section=Community')).json.questions;
  check('visible in track as community', inTrack.some((q) => q.id === created.json.id && q.source === 'community' && q.authorName === 'Friend'), JSON.stringify(inTrack).slice(0, 300));
  const adminRun = await waitFor(admin, (await admin.post('/submissions', { questionId: created.json.id, mode: 'run', files: { 'index.ts': tpl.solution } })).json.id);
  check('others can solve it (inline tests)', adminRun.status === 'passed', JSON.stringify(adminRun).slice(0, 300));
  const edited = await user.patch(qpath, { solutionFiles: { 'index.ts': 'export const solve = () => 0;' } });
  check('editing unpublishes until re-verified', edited.json.status === 'draft' && edited.json.verified === false, JSON.stringify(edited.json).slice(0, 200));
  const bad2 = await user.post(`${qpath}/verify`);
  check('verify catches broken solution', bad2.json.ok === false, JSON.stringify(bad2.json).slice(0, 200));
  const exp = await user.get(`${qpath}/export`);
  check('export in Git layout', Object.keys(exp.json.files).some((p) => /^dsa\/151-sum-of-an-array(-\d+)?\/tests\/index\.test\.ts$/.test(p)), JSON.stringify(Object.keys(exp.json.files)));
  check('others cannot edit', (await admin.get('/authoring/questions')).json.questions.length >= 1 && (await new Client().patch(qpath, { title: 'x' })).status === 401);
  check('delete (archives because it has submissions)', (await user.del(qpath)).status === 200 && (await new Client().get('/health')).status === 200);

  console.log('\nAdmin');
  check('users list', (await admin.get('/admin/users')).json.users.some((u) => u.email === email));
  const q = (await admin.get('/admin/queue')).json;
  check('queue stats show a worker', q.workers >= 1, JSON.stringify(q));
  check('content sync is idempotent', (await admin.post('/admin/content/sync')).json.updated === 0);
  const me = (await user.get('/auth/me')).json.user;
  check('admin disables user', (await admin.patch(`/admin/users/${me.id}`, { disabled: true })).json.ok === true);
  check('disabled user is logged out', (await user.get('/auth/me')).json.user === null);
  await admin.patch(`/admin/users/${me.id}`, { disabled: false });

  console.log('\nPassword reset');
  check('forgot password', (await anon.post('/auth/forgot-password', { email })).status === 200);
  await new Promise((r) => setTimeout(r, 500));
  try {
    const list = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}" subject:"Reset"`)}`)).json();
    const full = await (await fetch(`${MAILPIT}/api/v1/message/${list.messages[0].ID}`)).json();
    const token = /reset-password\?token=([A-Za-z0-9_-]+)/.exec(full.Text)?.[1];
    check('reset works', (await anon.post('/auth/reset-password', { token, password: 'newpassword1' })).status === 200);
    check('login with new password', (await new Client().post('/auth/login', { email, password: 'newpassword1' })).status === 200);
  } catch (e) {
    bad('reset email', e.message);
  }
  check('logout', (await admin.post('/auth/logout')).status === 200 && (await admin.get('/auth/me')).json.user === null);

  console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll smoke checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
