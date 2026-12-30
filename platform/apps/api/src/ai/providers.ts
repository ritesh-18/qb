// AI providers behind one interface. Pick one with AI_PROVIDER=bedrock|openai|gemini|mock.
// OpenAI and Gemini are called with plain fetch + server-sent events; Bedrock (Claude) uses Anthropic's Bedrock SDK,
// which handles AWS request signing.
import AnthropicBedrock, { AnthropicBedrockMantle } from '@anthropic-ai/bedrock-sdk';
import { BedrockRuntimeClient, ConverseStreamCommand, type ConverseStreamCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import Anthropic from '@anthropic-ai/sdk';
import type { AiMode } from '@qbank/shared';
import { config } from '../config.js';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface StreamResult {
  tokensIn: number | null;
  tokensOut: number | null;
}

export interface AiProvider {
  name: 'bedrock' | 'openai' | 'gemini' | 'mock';
  /** For display: one model, or "fast + smart" when the provider splits by mode. */
  model: string;
  /** The model that answers this mode. */
  modelFor(mode: AiMode): string;
  /** Streams text deltas to onDelta; resolves with token usage when the reply is complete. */
  stream(system: string, turns: ChatTurn[], onDelta: (text: string) => void, signal: AbortSignal, mode: AiMode, opts?: StreamOptions): Promise<StreamResult>;
}

export interface StreamOptions {
  /** Output budget for this call (some models spend part of it reasoning). Defaults to the provider's setting. */
  maxTokens?: number;
  /** Use this model instead of the provider's default for the mode (e.g. an admin-chosen interviewer model). */
  model?: string;
}

export class AiProviderError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
  }
}

/** Splits an SSE byte stream into the JSON payloads of its "data:" lines. Exported for tests. */
export async function* sseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.search(/\r?\n\r?\n/)) !== -1) {
      const event = buf.slice(0, idx);
      buf = buf.slice(idx).replace(/^\r?\n\r?\n/, '');
      const data = event
        .split(/\r?\n/)
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n');
      if (data) yield data;
    }
  }
  const tail = buf.trim();
  if (tail.startsWith('data:')) yield tail.slice(5).trimStart();
}

async function failure(res: Response, who: string): Promise<never> {
  let detail = '';
  try {
    const j = (await res.json()) as { error?: { message?: string } };
    detail = j.error?.message ?? '';
  } catch {
    /* not JSON */
  }
  // Never echo keys; provider messages are safe to show to admins in logs.
  const friendly =
    res.status === 401 || res.status === 403
      ? `${who} rejected the API key. Check it in .env.`
      : res.status === 429
        ? `${who} rate limit or quota reached. Try again later.`
        : `${who} error ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ''}`;
  throw new AiProviderError(friendly, res.status);
}

class OpenAiProvider implements AiProvider {
  name = 'openai' as const;
  model = config.ai.openaiModel;
  modelFor() {
    return this.model;
  }
  async stream(system: string, turns: ChatTurn[], onDelta: (t: string) => void, signal: AbortSignal, _mode?: AiMode, opts?: StreamOptions): Promise<StreamResult> {
    const res = await fetch(`${config.ai.openaiBaseUrl}/chat/completions`, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.ai.openaiKey}` },
      body: JSON.stringify({
        model: opts?.model || this.model,
        stream: true,
        stream_options: { include_usage: true },
        max_completion_tokens: opts?.maxTokens ?? config.ai.maxOutputTokens,
        messages: [{ role: 'system', content: system }, ...turns],
      }),
    });
    if (!res.ok || !res.body) return failure(res, 'OpenAI');
    const usage: StreamResult = { tokensIn: null, tokensOut: null };
    for await (const data of sseData(res.body)) {
      if (data === '[DONE]') break;
      const j = JSON.parse(data) as {
        choices?: { delta?: { content?: string } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
      };
      const text = j.choices?.[0]?.delta?.content;
      if (text) onDelta(text);
      if (j.usage) {
        usage.tokensIn = j.usage.prompt_tokens ?? null;
        usage.tokensOut = j.usage.completion_tokens ?? null;
      }
    }
    return usage;
  }
}

class GeminiProvider implements AiProvider {
  name = 'gemini' as const;
  model = config.ai.geminiModel;
  modelFor() {
    return this.model;
  }
  async stream(system: string, turns: ChatTurn[], onDelta: (t: string) => void, signal: AbortSignal, _mode?: AiMode, opts?: StreamOptions): Promise<StreamResult> {
    const url = `${config.ai.geminiBaseUrl}/models/${encodeURIComponent(opts?.model || this.model)}:streamGenerateContent?alt=sse`;
    const res = await fetch(url, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': config.ai.geminiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: turns.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.content }] })),
        generationConfig: { maxOutputTokens: opts?.maxTokens ?? config.ai.maxOutputTokens, temperature: 0.4 },
      }),
    });
    if (!res.ok || !res.body) return failure(res, 'Gemini');
    const usage: StreamResult = { tokensIn: null, tokensOut: null };
    for await (const data of sseData(res.body)) {
      const j = JSON.parse(data) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
      };
      const text = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('');
      if (text) onDelta(text);
      if (j.usageMetadata) {
        usage.tokensIn = j.usageMetadata.promptTokenCount ?? usage.tokensIn;
        usage.tokensOut = j.usageMetadata.candidatesTokenCount ?? usage.tokensOut;
      }
    }
    return usage;
  }
}

/**
 * Claude in Amazon Bedrock. Quick modes (hints, debugging, chat) go to the fast model, and the modes in
 * AI_SMART_MODES (review, interview, feedback) to the smart one.
 */
export class BedrockProvider implements AiProvider {
  name = 'bedrock' as const;
  private readonly b = config.ai.bedrock;
  model = `${this.b.fastModel} + ${this.b.smartModel}`;
  // Credentials resolve per request (instance role, profile, env keys or AWS_BEARER_TOKEN_BEDROCK).
  private readonly client =
    this.b.api === 'converse'
      ? null
      : this.b.api === 'runtime'
        ? new AnthropicBedrock({ awsRegion: this.b.region, baseURL: this.b.baseUrl, maxRetries: 1 })
        : new AnthropicBedrockMantle({ awsRegion: this.b.region, baseURL: this.b.baseUrl, maxRetries: 1 });
  /** Converse works for every Bedrock text model (Kimi, Llama, Nova, Claude...). Replaceable in tests. */
  converse: Pick<BedrockRuntimeClient, 'send'> | null =
    this.b.api === 'converse' ? new BedrockRuntimeClient({ region: this.b.region, endpoint: this.b.baseUrl, maxAttempts: 2 }) : null;

  private smart(mode: AiMode) {
    return config.ai.smartModes.includes(mode);
  }
  modelFor(mode: AiMode) {
    return this.smart(mode) ? this.b.smartModel : this.b.fastModel;
  }

  async stream(system: string, turns: ChatTurn[], onDelta: (t: string) => void, signal: AbortSignal, mode: AiMode, opts?: StreamOptions): Promise<StreamResult> {
    const model = opts?.model || this.modelFor(mode);
    const maxTokens = opts?.maxTokens ?? this.b.maxTokens;
    if (this.converse) return this.streamConverse(model, maxTokens, system, turns, onDelta, signal);
    const effort = this.smart(mode) ? this.b.smartEffort : this.b.fastEffort;
    try {
      const stream = this.client!.messages.stream(
        {
          model,
          max_tokens: maxTokens,
          // Follow-ups in a thread resend the same system prompt (question, code, tests), so cache it.
          cache_control: { type: 'ephemeral' },
          ...(effort ? { output_config: { effort } } : {}),
          system,
          messages: turns,
        },
        { signal },
      );
      let wrote = false;
      for await (const ev of stream) {
        if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta' && ev.delta.text) {
          wrote = true;
          onDelta(ev.delta.text);
        }
      }
      const final = await stream.finalMessage();
      if (final.stop_reason === 'refusal' && !wrote) throw new AiProviderError('The model declined to answer that. Try rephrasing your question.');
      if (final.stop_reason === 'max_tokens' && !wrote) throw new AiProviderError('The model ran out of room before answering. Raise BEDROCK_MAX_TOKENS.');
      const u = final.usage;
      return {
        tokensIn: u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
        tokensOut: u.output_tokens,
      };
    } catch (e) {
      throw bedrockError(e, model);
    }
  }

  private async streamConverse(model: string, maxTokens: number, system: string, turns: ChatTurn[], onDelta: (t: string) => void, signal: AbortSignal): Promise<StreamResult> {
    try {
      return await converseStream(this.converse!, model, maxTokens, system, turns, onDelta, signal);
    } catch (e) {
      throw converseError(e, model);
    }
  }
}

/** Converse streaming: text deltas go to the user; reasoning deltas (Kimi, etc.) are dropped. */
async function converseStream(
  client: Pick<BedrockRuntimeClient, 'send'>,
  model: string,
  maxTokens: number,
  system: string,
  turns: ChatTurn[],
  onDelta: (t: string) => void,
  signal: AbortSignal,
): Promise<StreamResult> {
  const out = (await client.send(
    new ConverseStreamCommand({
      modelId: model,
      system: [{ text: system }],
      messages: turns.map((t) => ({ role: t.role, content: [{ text: t.content }] })),
      inferenceConfig: { maxTokens },
    }),
    { abortSignal: signal },
  )) as ConverseStreamCommandOutput;
  const usage: StreamResult = { tokensIn: null, tokensOut: null };
  let wrote = false;
  let stop: string | undefined;
  for await (const ev of out.stream ?? []) {
    const text = ev.contentBlockDelta?.delta?.text;
    if (text) {
      wrote = true;
      onDelta(text);
    }
    if (ev.messageStop) stop = ev.messageStop.stopReason;
    if (ev.metadata?.usage) {
      usage.tokensIn = ev.metadata.usage.inputTokens ?? null;
      usage.tokensOut = ev.metadata.usage.outputTokens ?? null;
    }
    const streamErr = ev.internalServerException ?? ev.modelStreamErrorException ?? ev.throttlingException ?? ev.validationException ?? ev.serviceUnavailableException;
    if (streamErr) throw streamErr;
  }
  if (!wrote && stop === 'max_tokens') throw new AiProviderError('The model ran out of room before answering (it spent it thinking). Raise BEDROCK_MAX_TOKENS.');
  if (!wrote && (stop === 'guardrail_intervened' || stop === 'content_filtered')) throw new AiProviderError('The model declined to answer that. Try rephrasing your question.');
  return usage;
}

/** AWS SDK errors (Converse) -> safe messages. Never includes credentials. */
function converseError(e: unknown, model: string): unknown {
  if (e instanceof AiProviderError) return e;
  const err = e as { name?: string; message?: string; $metadata?: { httpStatusCode?: number } };
  const who = 'Amazon Bedrock';
  const msg = err.message ?? '';
  const region = config.ai.bedrock.region;
  switch (err.name) {
    case 'AbortError':
      return e;
    case 'UnrecognizedClientException':
    case 'InvalidSignatureException':
    case 'ExpiredTokenException':
      return new AiProviderError(`${who} rejected the AWS credentials. Check AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY, the instance role or AWS_PROFILE.`, 401);
    case 'AccessDeniedException':
      if (/INVALID_PAYMENT_INSTRUMENT/i.test(msg)) return new AiProviderError(`${who}: the AWS account has no valid payment method. Fix it in Billing → Payment preferences, then wait 5 minutes.`, 403);
      if (/being verified/i.test(msg)) return new AiProviderError(`${who}: your AWS account is still being verified, so model calls are blocked.`, 403);
      return new AiProviderError(`${who} denied access to ${model}. Enable the model in the Bedrock console and allow bedrock:InvokeModelWithResponseStream in IAM.`, 403);
    case 'ResourceNotFoundException':
      return new AiProviderError(`${who} has no model ${model} in ${region}. Check BEDROCK_MODEL_FAST / BEDROCK_MODEL_SMART and AWS_REGION.`, 404);
    case 'ValidationException':
      if (/model identifier is invalid|on-demand throughput isn/i.test(msg))
        return new AiProviderError(`${who} can't run ${model} in ${region} as written. Use its inference profile ID (for example us.<model id>).`, 400);
      return new AiProviderError(`${who} rejected the request: ${msg.slice(0, 200)}`, 400);
    case 'ThrottlingException':
    case 'ServiceQuotaExceededException':
      return new AiProviderError(`${who} rate limit or quota reached. Try again later.`, 429);
    case 'CredentialsProviderError':
      return new AiProviderError(`No AWS credentials found for ${who}. Set AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY, attach an instance role, or set AWS_PROFILE.`);
  }
  if (err.$metadata?.httpStatusCode) return new AiProviderError(`${who} error ${err.$metadata.httpStatusCode}: ${msg.slice(0, 200)}`, err.$metadata.httpStatusCode);
  return e;
}

/** Turns SDK errors into messages that are safe to show and say what to fix. Never includes credentials. */
function bedrockError(e: unknown, model: string): unknown {
  if (e instanceof AiProviderError || e instanceof Anthropic.APIUserAbortError) return e;
  const who = 'Amazon Bedrock';
  if (e instanceof Anthropic.AuthenticationError) return new AiProviderError(`${who} rejected the AWS credentials. Check the instance role, AWS_PROFILE or AWS_BEARER_TOKEN_BEDROCK.`, 401);
  if (e instanceof Anthropic.PermissionDeniedError && /INVALID_PAYMENT_INSTRUMENT/i.test(e.message))
    return new AiProviderError(`${who}: the AWS account has no valid payment method, so the Claude subscription can't start. Fix it in Billing → Payment preferences, then wait 5 minutes.`, 403);
  if (e instanceof Anthropic.PermissionDeniedError && /not available for this account/i.test(e.message))
    return new AiProviderError(`${who}: ${model} isn't available for this AWS account yet. Request access in the Bedrock console, or pick a model the account can use.`, 403);
  if (e instanceof Anthropic.PermissionDeniedError && /being verified/i.test(e.message))
    return new AiProviderError(`${who}: your AWS account is still being verified, so model calls are blocked. Try again after verification finishes.`, 403);
  if (e instanceof Anthropic.PermissionDeniedError)
    return new AiProviderError(`${who} denied access to ${model}. Enable the model in the Bedrock console and allow bedrock-mantle:CreateInference in IAM.`, 403);
  if (e instanceof Anthropic.NotFoundError) return new AiProviderError(`${who} has no model ${model} in ${config.ai.bedrock.region}. Check BEDROCK_MODEL_FAST / BEDROCK_MODEL_SMART, AWS_REGION and BEDROCK_API.`, 404);
  if (e instanceof Anthropic.RateLimitError) return new AiProviderError(`${who} rate limit or quota reached. Try again later.`, 429);
  if (e instanceof Anthropic.APIError && typeof e.status === 'number') return new AiProviderError(`${who} error ${e.status}: ${e.message.slice(0, 200)}`, e.status);
  if (e instanceof Anthropic.APIConnectionError) return new AiProviderError(`Could not reach ${who}. Try again.`);
  if (e instanceof Anthropic.AnthropicError && /credential/i.test(e.message))
    return new AiProviderError(`No AWS credentials found for ${who}. Attach an instance role, set AWS_PROFILE, or set AWS_BEARER_TOKEN_BEDROCK.`);
  return e;
}

/** Local testing without keys: a deterministic reply that shows what context the model would get. */
class MockProvider implements AiProvider {
  name = 'mock' as const;
  model = 'mock-1';
  modelFor() {
    return this.model;
  }
  async stream(system: string, turns: ChatTurn[], onDelta: (t: string) => void, signal: AbortSignal): Promise<StreamResult> {
    const last = turns.at(-1)?.content ?? '';
    if (system.includes('REPORT_JSON')) return this.say(MOCK_REPORT, onDelta, signal, system);
    if (system.includes('PARSE_RESUME_JSON')) return this.say(MOCK_RESUME, onDelta, signal, system);
    if (system.includes('PARSE_JD_JSON')) return this.say(MOCK_JD, onDelta, signal, system);
    if (system.includes('ROLE: INTERVIEWER')) {
      const candidateTurns = turns.filter((t) => t.role === 'user').length - 1; // minus the "joined the call" line
      const timeUp = /TIME LEFT: 0 min/.test(system);
      const reply =
        candidateTurns <= 0
          ? "Hi, I'm Maya, and I'll be your interviewer today. Let's start: can you walk me through how you'd approach this problem?"
          : timeUp
            ? "That's our time. Thanks for walking me through your thinking. Your feedback will be on screen in a moment. [END]"
            : `Good, that makes sense. What would change if the input were ten times larger?`;
      return this.say(reply, onDelta, signal, system);
    }
    const mode = /MODE: (\w+)/.exec(system)?.[1] ?? 'chat';
    const step = /HINT STEP: (\d)/.exec(system)?.[1];
    const question = /QUESTION TITLE: (.+)/.exec(system)?.[1];
    const reply = [
      `**[mock ${mode}${step ? ` · step ${step}` : ''}]** ${question ? `About *${question}*. ` : ''}`,
      mode === 'hint'
        ? step === '1'
          ? 'Think about which data structure gives you O(1) lookups for values you have already seen.'
          : step === '2'
            ? 'Key idea: walk the input once and remember what you have seen; stop as soon as you meet a repeat.'
            : 'Pseudocode:\n\n```\nseen = empty set\nfor x in input:\n  if x in seen: return answer\n  add x to seen\nreturn none\n```'
        : mode === 'debug'
          ? 'The failing test expects a different result for the edge case in its name. Check what your code returns for an empty input.'
          : mode === 'review'
            ? 'Time O(n), space O(n). Edge cases to mention: empty input, all equal values, very large n. Likely follow-up: can you do it in O(1) extra space?'
            : mode === 'interview'
              ? 'Good start. Now: what happens to your design when traffic grows 10x, and where is the single point of failure?'
              : mode === 'feedback'
                ? 'Situation and task are clear. Make the result measurable (a number, a before/after), and say what *you* did, not the team.'
                : `You asked: "${last.slice(0, 120)}". Set AI_PROVIDER=bedrock, openai or gemini for real answers.`,
    ].join('');
    return this.say(reply, onDelta, signal, system);
  }

  private async say(reply: string, onDelta: (t: string) => void, signal: AbortSignal, system: string): Promise<StreamResult> {
    for (const word of reply.split(/(?<=\s)/)) {
      if (signal.aborted) break;
      onDelta(word);
      await new Promise((r) => setTimeout(r, 12));
    }
    return { tokensIn: Math.round(system.length / 4), tokensOut: Math.round(reply.length / 4) };
  }
}

const MOCK_RESUME = JSON.stringify({
  headline: '(mock) Backend engineer, 4 years, payments',
  yearsExperience: 4,
  skills: ['TypeScript', 'Node.js', 'PostgreSQL', 'Redis', 'AWS'],
  experience: [{ company: 'Acme Pay', title: 'Software Engineer', period: '2022 - present', highlights: ['Cut p99 checkout latency from 900 ms to 250 ms'] }],
  projects: [{ name: 'Ledger service', summary: 'Double-entry ledger handling 2M transactions a day.', tech: ['Node.js', 'PostgreSQL'] }],
  education: ['B.Tech Computer Science, 2020'],
  certifications: [],
});

const MOCK_JD = JSON.stringify({
  title: '(mock) Senior Backend Engineer',
  company: 'Example Corp',
  seniority: 'senior',
  mustHave: ['Node.js', 'PostgreSQL', 'Kafka', 'System design'],
  niceToHave: ['Kubernetes'],
  responsibilities: ['Design event-driven services'],
  techStack: ['Node.js', 'PostgreSQL', 'Kafka', 'AWS'],
});

const MOCK_REPORT = JSON.stringify({
  verdict: 'lean_hire',
  overall: 3,
  summary: '(mock) Clear communication and a workable approach; complexity analysis needed prompting.',
  dimensions: [
    { name: 'Problem solving', score: 3, comment: 'Reached a working approach with one nudge.' },
    { name: 'Communication', score: 4, comment: 'Explained trade-offs clearly.' },
  ],
  strengths: ['Asked clarifying questions early'],
  improvements: ['State time and space complexity without being asked'],
  nextSteps: ['Practise two hashing problems this week'],
});

/** The configured provider, or null when AI is off or its key is missing. */
export function createProvider(): AiProvider | null {
  const p = config.ai.provider;
  if (p === 'bedrock') return new BedrockProvider();
  if (p === 'openai' && config.ai.openaiKey) return new OpenAiProvider();
  if (p === 'gemini' && config.ai.geminiKey) return new GeminiProvider();
  if (p === 'mock') return new MockProvider();
  return null;
}
