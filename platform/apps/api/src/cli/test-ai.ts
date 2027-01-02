// npm run test:ai -w @qbank/api
// Tests the real Bedrock (Claude), OpenAI and Gemini code paths against a local server that speaks their streaming formats
// (no keys, no network). Checks request shape, auth headers, delta parsing, usage, and error handling.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

let failures = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failures++;
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : `  <- ${detail}`}`);
};

/** Speaks the Anthropic Messages streaming format, as Claude in Amazon Bedrock does. */
function bedrock(headers: Record<string, string | string[] | undefined>, body: any, res: import('node:http').ServerResponse) {
  const token = headers.authorization === 'Bearer bad' || headers['x-api-key'] === 'bad';
  if (token) {
    res.writeHead(401, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'bad token' } }));
  }
  if (body.model === 'anthropic.nope') {
    res.writeHead(404, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ type: 'error', error: { type: 'not_found_error', message: 'model not found' } }));
  }
  const refuse = JSON.stringify(body.messages).includes('REFUSE');
  const ev = (type: string, data: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  const out = [
    ev('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 200, output_tokens: 1, cache_read_input_tokens: 50, cache_creation_input_tokens: 10 } } }),
    ...(refuse
      ? []
      : [
          // A thinking block first: only text should reach the user.
          ev('content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } }),
          ev('content_block_delta', { index: 0, delta: { type: 'thinking_delta', thinking: 'secret reasoning' } }),
          ev('content_block_delta', { index: 0, delta: { type: 'signature_delta', signature: 'sig' } }),
          ev('content_block_stop', { index: 0 }),
          ev('content_block_start', { index: 1, content_block: { type: 'text', text: '' } }),
          ev('content_block_delta', { index: 1, delta: { type: 'text_delta', text: 'Try a ' } }),
          ev('content_block_delta', { index: 1, delta: { type: 'text_delta', text: 'sliding window.' } }),
          ev('content_block_stop', { index: 1 }),
        ]),
    ev('message_delta', { delta: { stop_reason: refuse ? 'refusal' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 9 } }),
    ev('message_stop', {}),
  ].join('');
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  res.write(out.slice(0, 50));
  setTimeout(() => res.end(out.slice(50)), 20);
}

const seen: { path: string; headers: Record<string, string | string[] | undefined>; body: any }[] = [];
const server = createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', () => {
    seen.push({ path: req.url ?? '', headers: req.headers, body: raw ? JSON.parse(raw) : null });
    const body = raw ? JSON.parse(raw) : {};
    if (req.url?.startsWith('/bedrock/')) return bedrock(req.headers, body, res);
    if (req.headers.authorization === 'Bearer bad' || req.headers['x-goog-api-key'] === 'bad') {
      res.writeHead(401, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'invalid key' } }));
      return;
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    if (req.url?.startsWith('/openai/chat/completions')) {
      // Split chunks mid-event on purpose to exercise the buffering.
      const events = [
        { choices: [{ delta: { role: 'assistant' } }] },
        { choices: [{ delta: { content: 'Use a ' } }] },
        { choices: [{ delta: { content: 'hash set.' } }] },
        { choices: [], usage: { prompt_tokens: 120, completion_tokens: 7 } },
      ];
      const text = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('') + 'data: [DONE]\n\n';
      res.write(text.slice(0, 37));
      setTimeout(() => res.end(text.slice(37)), 20);
    } else {
      const events = [
        { candidates: [{ content: { parts: [{ text: 'Think about ' }] } }] },
        { candidates: [{ content: { parts: [{ text: 'two pointers.' }] } }], usageMetadata: { promptTokenCount: 90, candidatesTokenCount: 5 } },
      ];
      res.end(events.map((e) => `data: ${JSON.stringify(e)}\r\n\r\n`).join(''));
    }
  });
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const port = (server.address() as AddressInfo).port;

// The providers module reads `config` from ../config.js; patch the shared instance directly.
const shared = await import('../config.js');
const setShared = (env: Record<string, string>) =>
  Object.assign(shared.config.ai, {
    provider: env.AI_PROVIDER,
    openaiKey: env.OPENAI_API_KEY ?? '',
    geminiKey: env.GEMINI_API_KEY ?? '',
    openaiBaseUrl: `http://127.0.0.1:${port}/openai`,
    geminiBaseUrl: `http://127.0.0.1:${port}/gemini`,
  });
Object.assign(shared.config.ai.bedrock, {
  baseUrl: `http://127.0.0.1:${port}/bedrock`,
  fastModel: 'anthropic.claude-haiku-5-5',
  smartModel: 'anthropic.claude-sonnet-5-5',
  fastEffort: 'low',
  smartEffort: 'medium',
});
shared.config.ai.smartModes = ['review', 'interview', 'feedback'];
const { createProvider } = await import('../ai/providers.js');
async function run(env: Record<string, string>, mode: import('@qbank/shared').AiMode = 'hint', last = 'hint?') {
  setShared(env);
  const p = createProvider();
  if (!p) return { p, text: '', usage: null as any, error: 'no provider' };
  let text = '';
  try {
    const usage = await p.stream('SYSTEM PROMPT', [{ role: 'user', content: 'hello' }, { role: 'assistant', content: 'hi' }, { role: 'user', content: last }], (d) => (text += d), new AbortController().signal, mode);
    return { p, text, usage, error: null };
  } catch (e) {
    return { p, text, usage: null, error: (e as Error).message };
  }
}

const o = await run({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'sk-test' });
const oReq = seen.at(-1)!;
check('openai: streams the text', o.text === 'Use a hash set.', JSON.stringify(o.text));
check('openai: reads token usage', o.usage?.tokensIn === 120 && o.usage?.tokensOut === 7, JSON.stringify(o.usage));
check('openai: bearer auth header', oReq.headers.authorization === 'Bearer sk-test');
check('openai: system prompt first, then the turns', oReq.body.messages[0].role === 'system' && oReq.body.messages[0].content === 'SYSTEM PROMPT' && oReq.body.messages.length === 4);
check('openai: stream + usage requested', oReq.body.stream === true && oReq.body.stream_options?.include_usage === true);

const g = await run({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'g-test' });
const gReq = seen.at(-1)!;
check('gemini: streams the text (CRLF events)', g.text === 'Think about two pointers.', JSON.stringify(g.text));
check('gemini: reads token usage', g.usage?.tokensIn === 90 && g.usage?.tokensOut === 5, JSON.stringify(g.usage));
check('gemini: key header, not in the URL', gReq.headers['x-goog-api-key'] === 'g-test' && !gReq.path.includes('key='));
check('gemini: system instruction + roles mapped', gReq.body.systemInstruction.parts[0].text === 'SYSTEM PROMPT' && gReq.body.contents[1].role === 'model' && gReq.body.contents.length === 3);
check('gemini: SSE endpoint', gReq.path.includes(':streamGenerateContent?alt=sse'));

const bad = await run({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'bad' });
check('bad key -> friendly error, no key echoed', !!bad.error && /rejected the API key/.test(bad.error) && !bad.error.includes('bad'), String(bad.error));
const badG = await run({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'bad' });
check('gemini bad key -> friendly error', !!badG.error && /rejected the API key/.test(badG.error), String(badG.error));
check('missing key -> assistant off', (await run({ AI_PROVIDER: 'openai', OPENAI_API_KEY: '' })).p === null);
check('provider off by default', (await run({ AI_PROVIDER: '' })).p === null);

// Bedrock: a Bedrock API key (bearer token) is the simplest credential to fake; SigV4 signing is the SDK's job.
process.env.AWS_BEARER_TOKEN_BEDROCK = 'br-test';
const bh = await run({ AI_PROVIDER: 'bedrock' }, 'hint');
const bhReq = seen.at(-1)!;
check('bedrock: streams only the text (thinking hidden)', bh.text === 'Try a sliding window.', JSON.stringify(bh.text ?? bh.error));
check('bedrock: usage counts cached input too', bh.usage?.tokensIn === 260 && bh.usage?.tokensOut === 9, JSON.stringify(bh.usage));
check('bedrock: Messages API path', bhReq.path === '/bedrock/v1/messages', bhReq.path);
check('bedrock: bearer token sent', bhReq.headers.authorization === 'Bearer br-test' || bhReq.headers['x-api-key'] === 'br-test', JSON.stringify({ a: bhReq.headers.authorization, k: bhReq.headers['x-api-key'] }));
check('bedrock: hint -> Haiku at low effort', bhReq.body.model === 'anthropic.claude-haiku-5-5' && bhReq.body.output_config?.effort === 'low', JSON.stringify([bhReq.body.model, bhReq.body.output_config]));
check('bedrock: system prompt + turns, streaming, cached', bhReq.body.system === 'SYSTEM PROMPT' && bhReq.body.messages.length === 3 && bhReq.body.stream === true && bhReq.body.cache_control?.type === 'ephemeral');
check('bedrock: modelFor routes hint/debug/chat to Haiku', ['hint', 'debug', 'chat'].every((m) => bh.p!.modelFor(m as never) === 'anthropic.claude-haiku-5-5'));
await run({ AI_PROVIDER: 'bedrock' }, 'review');
const brReq = seen.at(-1)!;
check('bedrock: review -> Sonnet at medium effort', brReq.body.model === 'anthropic.claude-sonnet-5-5' && brReq.body.output_config?.effort === 'medium', JSON.stringify([brReq.body.model, brReq.body.output_config]));
check('bedrock: modelFor routes interview/feedback to Sonnet', ['interview', 'feedback'].every((m) => bh.p!.modelFor(m as never) === 'anthropic.claude-sonnet-5-5'));
const refused = await run({ AI_PROVIDER: 'bedrock' }, 'chat', 'REFUSE');
check('bedrock: refusal -> friendly error', /declined/.test(String(refused.error)), String(refused.error));
process.env.AWS_BEARER_TOKEN_BEDROCK = 'bad';
const bb = await run({ AI_PROVIDER: 'bedrock' });
check('bedrock: bad credentials -> friendly error, no token echoed', /rejected the AWS credentials/.test(String(bb.error)) && !String(bb.error).includes('bad'), String(bb.error));
process.env.AWS_BEARER_TOKEN_BEDROCK = 'br-test';
shared.config.ai.bedrock.fastModel = 'anthropic.nope';
const nf = await run({ AI_PROVIDER: 'bedrock' });
check('bedrock: unknown model -> says which model and region', /no model anthropic\.nope in /.test(String(nf.error)), String(nf.error));

// Bedrock Converse (any model, e.g. Kimi): stub the AWS client so no network or keys are needed.
Object.assign(shared.config.ai.bedrock, { api: 'converse', fastModel: 'us.moonshotai.kimi-k3.1', smartModel: 'us.moonshotai.kimi-k3.1', baseUrl: undefined });
setShared({ AI_PROVIDER: 'bedrock' });
const cp = createProvider() as any;
const sent: any[] = [];
const fakeSend = (events: any[] | Error) => async (cmd: any) => {
  sent.push(cmd.input);
  if (events instanceof Error) throw events;
  return { stream: (async function* () { for (const e of events) yield e; })() };
};
cp.converse = { send: fakeSend([
  { messageStart: { role: 'assistant' } },
  { contentBlockDelta: { contentBlockIndex: 0, delta: { reasoningContent: { text: 'hidden thoughts' } } } },
  { contentBlockDelta: { contentBlockIndex: 1, delta: { text: 'Use a ' } } },
  { contentBlockDelta: { contentBlockIndex: 1, delta: { text: 'hash map.' } } },
  { messageStop: { stopReason: 'end_turn' } },
  { metadata: { usage: { inputTokens: 118, outputTokens: 152 } } },
]) };
let ct = '';
const cu = await cp.stream('SYS', [{ role: 'user', content: 'hello' }, { role: 'assistant', content: 'hi' }, { role: 'user', content: 'hint?' }], (d: string) => (ct += d), new AbortController().signal, 'hint');
check('converse: streams only the text (reasoning hidden)', ct === 'Use a hash map.', JSON.stringify(ct));
check('converse: reads token usage', cu.tokensIn === 118 && cu.tokensOut === 152, JSON.stringify(cu));
const ci = sent.at(-1);
check('converse: model, system and turns mapped', ci.modelId === 'us.moonshotai.kimi-k3.1' && ci.system[0].text === 'SYS' && ci.messages.length === 3 && ci.messages[1].role === 'assistant' && ci.messages[2].content[0].text === 'hint?', JSON.stringify(ci));
const cerr = async (name: string, message: string) => {
  cp.converse = { send: fakeSend(Object.assign(new Error(message), { name })) };
  try { await cp.stream('SYS', [{ role: 'user', content: 'x' }], () => {}, new AbortController().signal, 'chat'); return 'no error'; } catch (e) { return (e as Error).message; }
};
check('converse: payment problem -> friendly error', /no valid payment method/.test(await cerr('AccessDeniedException', 'Model access is denied due to INVALID_PAYMENT_INSTRUMENT')));
check('converse: bad keys -> friendly error', /rejected the AWS credentials/.test(await cerr('UnrecognizedClientException', 'The security token included in the request is invalid.')));
check('converse: bare model id -> suggests the inference profile', /inference profile/.test(await cerr('ValidationException', 'Invocation of model ID moonshotai.kimi-k3.1 with on-demand throughput isn’t supported.')));
cp.converse = { send: fakeSend([{ contentBlockDelta: { delta: { reasoningContent: { text: 'thinking...' } } } }, { messageStop: { stopReason: 'max_tokens' } }]) };
check('converse: only thinking, then cut off -> says raise BEDROCK_MAX_TOKENS', /BEDROCK_MAX_TOKENS/.test(await cp.stream('S', [{ role: 'user', content: 'x' }], () => {}, new AbortController().signal, 'chat').then(() => 'no error', (e: Error) => e.message)));

// Scorecard parsing: tolerant of fences and stray text, strict about ranges.
const { parseReport } = await import('../interview/interview.service.js');
const pr = parseReport('Here you go:\n```json\n{"verdict":"hire","overall":9,"summary":"ok","dimensions":[{"name":"Coding","score":0,"comment":"c"}],"strengths":["a",""],"improvements":"nope","nextSteps":["x"]}\n```');
check('scorecard: JSON found inside fences and prose', pr?.verdict === 'hire', JSON.stringify(pr));
check('scorecard: scores clamped to 1-5, bad lists dropped', pr?.overall === 5 && pr?.dimensions[0]?.score === 1 && pr?.strengths.length === 1 && pr?.improvements.length === 0, JSON.stringify(pr));
check('scorecard: unknown verdict derived from the score', parseReport('{"verdict":"maybe","overall":2,"summary":""}')?.verdict === 'lean_no');
check('scorecard: not JSON -> null', parseReport('I think they did well.') === null);

// Resume / JD parser helpers
const { redact, matchDocs, normaliseResume, extractDocText } = await import('../interview/docs.service.js');
const rd = redact('Asha K | asha.k@mail.com | +91 98765 43210 | (555) 123-4567 | linkedin.com/in/asha | https://github.com/asha\nBuilt a ledger serving 2,000,000 tx/day in 2023.');
check('redact: email, phones and links removed', !/@|98765|555|linkedin|github/.test(rd.text) && rd.count === 5, JSON.stringify(rd));
check('redact: numbers in the work history are kept', /2,000,000 tx\/day in 2023/.test(rd.text), rd.text);
const nr = normaliseResume({ headline: 'x', yearsExperience: '4', skills: ['Go', 'Go', '', 7], experience: [{ company: 'A', title: 'B', highlights: ['h'] }, {}], projects: 'nope' });
check('resume normalised: dedupe, drop junk, coerce years', nr.yearsExperience === 4 && nr.skills.join() === 'Go' && nr.experience.length === 1 && nr.projects.length === 0, JSON.stringify(nr));
const m = matchDocs(
  { headline: 'Backend, Node.js', yearsExperience: 4, skills: ['Node.js', 'PostgreSQL'], experience: [], projects: [], education: [], certifications: [] },
  'Built services in nodejs',
  { title: 'SBE', company: '', seniority: '', mustHave: ['4+ years in Node.js or Go', 'Experience with Kafka or similar'], niceToHave: [], responsibilities: ['Own on-call'], techStack: ['Node.js', 'Go', 'Kafka'] },
);
check('match: "X or Y" requirements count either one', m.matched.includes('4+ years in Node.js or Go') && m.gaps.join() === 'Experience with Kafka or similar', JSON.stringify(m));
check('match: gaps become focus areas', m.focusAreas[0] === 'Probe: Experience with Kafka or similar', JSON.stringify(m.focusAreas));
const txt = await extractDocText(Buffer.from('Plain text resume. '.repeat(10)));
check('extract: plain text passes through', txt.startsWith('Plain text resume.'));
const bin = await extractDocText(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3, 4, 5, 6, 7, 0, 0, 1, 2, 3, 4, 5, 6])).then(() => 'accepted', (e: Error) => e.message);
check('extract: images rejected', /PDF, DOCX or plain-text/.test(bin), bin);

// Languages: content sync, file-name rules and prompts.
{
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { scanContent, readLanguages } = await import('../content/sync.js');
  const { checkLanguageFiles, CreateSubmissionSchema } = await import('@qbank/shared');
  const root = mkdtempSync(join(tmpdir(), 'qbank-lang-'));
  try {
    const put = (p: string, text: string) => {
      mkdirSync(join(root, p, '..'), { recursive: true });
      writeFileSync(join(root, p), text);
    };
    const q = 'dsa/001-two-sum';
    put(`${q}/README.md`, '# 001 · Two Sum\n\n## L1 · Basic\n\n## L2 · Faster\n\n## L3 · Stream\n');
    put(`${q}/src/index.ts`, 'export function twoSum() {}\n');
    put(`${q}/tests/index.test.ts`, "import { it } from 'vitest';\n");
    put(`${q}/tests/helpers.ts`, 'export const h = 1;\n');
    put(`${q}/solution/index.ts`, 'export function twoSum() { return []; }\n');
    put(`${q}/starters/solution.py`, 'def two_sum(nums, target):\n    pass\n');
    put(`${q}/starters/Solution.java`, 'class Solution {}\n');
    put(`${q}/solutions/python/solution.py`, 'def two_sum(nums, target):\n    return []\n');
    put(`${q}/solutions/python/notes.md`, 'not code');
    put(
      `${q}/bridge.json`,
      JSON.stringify({ version: 1, entry: 'twoSum', languages: { python: { levels: ['L1', 'L2', 'L9'], note: 'L3 uses a generator: TypeScript/JavaScript only' }, java: { levels: ['L1', 'L2', 'L3'] }, cpp: { levels: ['L1'] }, ruby: { levels: ['L1'] } } }),
    );
    put('bug-squash/01-ledger/README.md', '# 01 · Ledger\n');
    put('bug-squash/01-ledger/src/index.ts', 'export {}\n');
    put('bug-squash/01-ledger/tests/index.test.ts', "import { it } from 'vitest';\n");
    put('bug-squash/01-ledger/checks/index.test.ts', "import { h } from '../tests/helpers';\n");
    put('dsa/002-bad-bridge/README.md', '# 002 · Bad\n');
    put('dsa/002-bad-bridge/bridge.json', '{ nope');
    put('dsa/002-bad-bridge/starters/solution.py', 'pass\n');
    const warnings: string[] = [];
    const rows = scanContent(root, (m) => warnings.push(m));
    const two = rows.find((r) => r.id === q)!;
    check('sync: languages = ts + bridge languages that have a starter, in order', JSON.stringify(two.languages) === '["ts","python","java"]', JSON.stringify(two.languages));
    check('sync: starters read by exact name', two.langStarters?.python?.['solution.py']?.startsWith('def two_sum') === true && !two.langStarters?.cpp, JSON.stringify(two.langStarters));
    check('sync: solutions/<lang>/ read, only that language\'s files', Object.keys(two.langSolutions?.python ?? {}).join() === 'solution.py' && !two.langSolutions?.java, JSON.stringify(two.langSolutions));
    check('sync: lang levels filtered to L1-L3', JSON.stringify(two.langLevels) === '{"python":["L1","L2"],"java":["L1","L2","L3"]}', JSON.stringify(two.langLevels));
    check('sync: whole bridge.json stored', (two.bridge as { entry?: string } | null)?.entry === 'twoSum');
    check('sync: tests (with helpers) stored for git questions', Object.keys(two.testFiles ?? {}).sort().join() === 'helpers.ts,index.test.ts', JSON.stringify(Object.keys(two.testFiles ?? {})));
    const bug = rows.find((r) => r.id === 'bug-squash/01-ledger')!;
    check('sync: bug-squash hidden checks stored', Object.keys(bug.checkFiles ?? {}).join() === 'index.test.ts' && bug.hasChecks === true, JSON.stringify(bug.checkFiles));
    check('sync: no bridge.json -> TypeScript only', JSON.stringify(bug.languages) === '["ts"]' && bug.bridge === null);
    const bad = rows.find((r) => r.id === 'dsa/002-bad-bridge')!;
    check('sync: invalid bridge.json -> TypeScript only, with a warning', JSON.stringify(bad.languages) === '["ts"]' && warnings.some((w) => /invalid JSON/.test(w)), JSON.stringify(warnings));
    const before = two.contentHash;
    put(`${q}/starters/solution.py`, 'def two_sum(nums, target):\n    return None\n');
    check('sync: a starter change changes the content hash', scanContent(root).find((r) => r.id === q)!.contentHash !== before);
    check('sync: readLanguages without bridge.json', JSON.stringify(readLanguages(join(root, 'bug-squash/01-ledger')).languages) === '["ts"]');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  check('files: .py accepted for python', checkLanguageFiles('python', { 'solution.py': '' }) === null);
  check('files: .ts rejected for python', /not a Python file/.test(checkLanguageFiles('python', { 'index.ts': '' }) ?? ''));
  check('files: C++ headers accepted', checkLanguageFiles('cpp', { 'solution.cpp': '', 'util.h': '', 'x/y.hpp': '' }) === null);
  check('files: .js rejected for ts', checkLanguageFiles('ts', { 'index.js': '' }) !== null);
  check('files: level-prefixed names ok', checkLanguageFiles('java', { 'L1/Solution.java': '' }) === null);
  check('files: ".." rejected', /Invalid file path/.test(checkLanguageFiles('python', { '../x.py': '' }) ?? ''));
  const parsed = CreateSubmissionSchema.safeParse({ questionId: 'dsa/001-two-sum', files: { 'solution.py': 'x' } });
  check('schema: language defaults to ts', parsed.success && parsed.data.language === 'ts', JSON.stringify(parsed));
  check('schema: unknown language rejected', !CreateSubmissionSchema.safeParse({ questionId: 'x', files: { 'a.rb': 'x' }, language: 'ruby' }).success);

  const { buildSystemPrompt } = await import('../ai/prompts.js');
  const py = buildSystemPrompt({ mode: 'hint', hintStep: 1, question: { title: 'Two Sum', track: 'dsa', kind: 'code', readme: '# Two Sum' }, files: { 'solution.py': 'def two_sum(): pass' }, language: 'python' });
  check('ai prompt: states the learner\'s language and forbids switching', /LEARNER'S LANGUAGE: Python/.test(py) && /Never switch them to TypeScript/.test(py));
  check('ai prompt: includes the learner\'s code', py.includes('def two_sum(): pass'));
  const { interviewerPrompt, reportPrompt } = await import('../interview/prompts.js');
  const ip = interviewerPrompt({ kind: 'coding', voice: false, title: 'Two Sum', readme: '# x', elapsedMin: 1, durationMin: 30, files: { 'Solution.java': 'class Solution {}' }, run: null, language: 'java', name: 'Sam', extraInstructions: '' });
  check('interviewer prompt: states the candidate\'s language', /CANDIDATE'S LANGUAGE: Java/.test(ip) && ip.includes('class Solution {}'));
  const rp = reportPrompt('coding', 'Two Sum', null, 'CANDIDATE: hi', { 'solution.cpp': 'int main(){}' }, null, 'cpp');
  check('scorecard prompt: states the candidate\'s language', /CANDIDATE'S LANGUAGE: C\+\+/.test(rp));
  check('system design prompt: no language line', !/CANDIDATE'S LANGUAGE/.test(interviewerPrompt({ kind: 'system_design', voice: false, title: 'x', readme: null, elapsedMin: 0, durationMin: 30, files: null, run: null, language: 'python', name: 'S', extraInstructions: '' })));
}

server.close();
console.log(failures ? `\n${failures} AI provider check(s) failed` : '\nAll AI provider checks passed');
process.exit(failures ? 1 : 0);
