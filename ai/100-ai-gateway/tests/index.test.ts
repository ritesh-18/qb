import { describe, it, expect, vi } from 'vitest';
import {
  Gateway,
  GatewayError,
  compose,
  type GatewayOptions,
  type LogEntry,
  type Middleware,
  type Provider,
  type ProviderRequest,
} from '../src/index';

/** A mock provider. `failures` makes the first N calls throw. */
function mockProvider(name: string, models: string[], failures = 0) {
  let calls = 0;
  const complete = vi.fn(async (req: ProviderRequest) => {
    calls++;
    if (calls <= failures) throw new Error(`${name} 503`);
    return { text: `${name}:${req.prompt}`, inputTokens: req.prompt.length, outputTokens: 5 };
  });
  const p: Provider = { name, models, complete };
  return { p, complete };
}

const KEYS: GatewayOptions['keys'] = {
  'sk-team-a': { id: 'team-a' },
  'sk-team-b': { id: 'team-b', allowedModels: ['small'] },
};

function setup(over: Partial<GatewayOptions> = {}) {
  let t = 1_000;
  const clock = { now: () => t, advance: (ms: number) => (t += ms) };
  const sleep = vi.fn(async (_ms: number) => {});
  const openai = mockProvider('openai', ['small', 'large']);
  const gw = new Gateway({ keys: KEYS, providers: [openai.p], now: clock.now, sleep, ...over });
  return { gw, clock, sleep, openai };
}

const req = (prompt = 'hi', model = 'small', apiKey = 'sk-team-a') => ({ apiKey, model, prompt });

describe('L1 · auth and routing to providers', () => {
  it('routes a valid request to the provider that serves the model', async () => {
    const { gw, openai } = setup();
    const res = await gw.handle(req('hello'));
    expect(res).toEqual({ text: 'openai:hello', provider: 'openai', model: 'small', cached: false, usage: { inputTokens: 5, outputTokens: 5 } });
    expect(openai.complete).toHaveBeenCalledWith({ model: 'small', prompt: 'hello', maxTokens: 256 });
  });

  it('picks the first provider that lists the model and passes maxTokens through', async () => {
    const a = mockProvider('anthropic', ['claude']);
    const { gw, openai } = setup({ providers: [mockProvider('openai', ['small']).p, a.p] });
    const res = await gw.handle({ ...req('x', 'claude'), maxTokens: 50 });
    expect(res.provider).toBe('anthropic');
    expect(a.complete).toHaveBeenCalledWith({ model: 'claude', prompt: 'x', maxTokens: 50 });
    expect(openai.complete).not.toHaveBeenCalled();
  });

  it('rejects an unknown key with 401 invalid_key', async () => {
    const { gw, openai } = setup();
    const err = await gw.handle(req('hi', 'small', 'sk-wrong')).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(GatewayError);
    expect(err).toMatchObject({ status: 401, code: 'invalid_key' });
    expect(openai.complete).not.toHaveBeenCalled();
    await expect(gw.handle(req('hi', 'small', 'toString'))).rejects.toMatchObject({ status: 401 }); // no prototype keys
  });

  it('enforces allowedModels with 403 and unknown models with 404', async () => {
    const { gw } = setup();
    await expect(gw.handle(req('hi', 'large', 'sk-team-b'))).rejects.toMatchObject({ status: 403, code: 'model_not_allowed' });
    await expect(gw.handle(req('hi', 'mystery'))).rejects.toMatchObject({ status: 404, code: 'model_not_found' });
  });

  it('wraps provider failures as 502 provider_error', async () => {
    const bad = mockProvider('openai', ['small'], 99);
    const { gw } = setup({ providers: [bad.p] });
    await expect(gw.handle(req())).rejects.toMatchObject({ status: 502, code: 'provider_error' });
    await expect(gw.handle(req())).rejects.toThrow(/openai 503/);
  });
});

describe('L2 · rate limits, retries and caching as a middleware chain', () => {
  it('compose runs middlewares as an onion and guards against double next()', async () => {
    const order: string[] = [];
    const mw = (name: string): Middleware => async (_ctx, next) => {
      order.push(`${name}>`);
      const r = await next();
      order.push(`<${name}`);
      return r;
    };
    const final = async () => {
      order.push('final');
      return { text: '', provider: 'p', model: 'm', cached: false, usage: { inputTokens: 0, outputTokens: 0 } };
    };
    await compose([mw('a'), mw('b')], final)({ req: req(), attempts: 0 });
    expect(order).toEqual(['a>', 'b>', 'final', '<b', '<a']);
    const twice: Middleware = async (_ctx, next) => {
      await next();
      return next();
    };
    await expect(compose([twice], final)({ req: req(), attempts: 0 })).rejects.toThrow(/multiple times/);
  });

  it('rate limits each key with a token bucket that refills over time', async () => {
    const { gw, clock } = setup({ rateLimit: { capacity: 2, refillPerSec: 1 } });
    await gw.handle(req());
    await gw.handle(req());
    await expect(gw.handle(req())).rejects.toMatchObject({ status: 429, code: 'rate_limited' });
    await gw.handle(req('hi', 'small', 'sk-team-b')); // other keys have their own bucket
    clock.advance(1000);
    await expect(gw.handle(req())).resolves.toMatchObject({ provider: 'openai' });
    await expect(gw.handle(req())).rejects.toMatchObject({ status: 429 });
  });

  it('a per-key rate limit overrides the default', async () => {
    const { gw } = setup({
      keys: { ...KEYS, 'sk-vip': { id: 'vip', rateLimit: { capacity: 3, refillPerSec: 0 } } },
      rateLimit: { capacity: 1, refillPerSec: 0 },
    });
    for (let i = 0; i < 3; i++) await gw.handle(req('hi', 'small', 'sk-vip'));
    await expect(gw.handle(req('hi', 'small', 'sk-vip'))).rejects.toMatchObject({ status: 429 });
  });

  it('retries provider errors with exponential backoff', async () => {
    const flaky = mockProvider('openai', ['small'], 2);
    const { gw, sleep } = setup({ providers: [flaky.p], retry: { retries: 3, baseDelayMs: 100 } });
    const res = await gw.handle(req());
    expect(res.text).toBe('openai:hi');
    expect(flaky.complete).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200]);
  });

  it('does not retry auth or routing errors', async () => {
    const { gw, sleep, openai } = setup({ retry: { retries: 3, baseDelayMs: 10 } });
    await expect(gw.handle(req('hi', 'mystery'))).rejects.toMatchObject({ status: 404 });
    expect(sleep).not.toHaveBeenCalled();
    expect(openai.complete).not.toHaveBeenCalled();
  });

  it('caches successful responses per key, model, prompt and maxTokens until the TTL expires', async () => {
    const { gw, clock, openai } = setup({ cacheTtlMs: 60_000 });
    await gw.handle(req('same'));
    const hit = await gw.handle(req('same'));
    expect(hit.cached).toBe(true);
    expect(hit.text).toBe('openai:same');
    expect(openai.complete).toHaveBeenCalledTimes(1);
    await gw.handle({ ...req('same'), maxTokens: 10 }); // different maxTokens → miss
    await gw.handle(req('same', 'small', 'sk-team-b')); // different key → miss
    expect(openai.complete).toHaveBeenCalledTimes(3);
    clock.advance(60_000);
    expect((await gw.handle(req('same'))).cached).toBe(false);
  });

  it('custom middlewares run after auth and before the cache and provider', async () => {
    const redact: Middleware = (ctx, next) => {
      ctx.req = { ...ctx.req, prompt: ctx.req.prompt.replace(/\d{4}-\d{4}/g, '[card]') };
      return next();
    };
    const seen: Array<string | undefined> = [];
    const spy: Middleware = (ctx, next) => {
      seen.push(ctx.key?.id);
      return next();
    };
    const { gw, openai } = setup({ middlewares: [spy, redact] });
    await gw.handle(req('card 1234-5678'));
    expect(seen).toEqual(['team-a']);
    expect(openai.complete.mock.calls[0]![0].prompt).toBe('card [card]');
    await expect(gw.handle(req('x', 'small', 'bad'))).rejects.toMatchObject({ status: 401 });
    expect(seen).toHaveLength(1); // auth failed before custom middleware
  });
});

describe('L3 · usage metering, fallback and structured logs', () => {
  it('falls back to the next provider after retries are exhausted', async () => {
    const down = mockProvider('openai', ['gpt'], 99);
    const backup = mockProvider('azure', ['gpt']);
    const { gw } = setup({ providers: [down.p, backup.p], retry: { retries: 1, baseDelayMs: 10 } });
    const res = await gw.handle(req('q', 'gpt'));
    expect(res.provider).toBe('azure');
    expect(down.complete).toHaveBeenCalledTimes(2);
    expect(backup.complete).toHaveBeenCalledTimes(1);
  });

  it('meters usage per key: tokens from providers, cache hits and errors counted separately', async () => {
    const { gw } = setup({ cacheTtlMs: 1000, rateLimit: { capacity: 3, refillPerSec: 0 } });
    await gw.handle(req('abc')); // 3 input + 5 output
    await gw.handle(req('abc')); // cache hit: no tokens
    await gw.handle(req('hello')); // 5 + 5
    await gw.handle(req('x')).catch(() => {}); // rate limited
    expect(gw.usage('team-a')).toEqual({ requests: 4, cacheHits: 1, errors: 1, inputTokens: 8, outputTokens: 10 });
    expect(gw.usage('nobody')).toEqual({ requests: 0, cacheHits: 0, errors: 0, inputTokens: 0, outputTokens: 0 });
  });

  it('writes one structured log entry per request, success or failure', async () => {
    const logs: LogEntry[] = [];
    const flaky = mockProvider('openai', ['small'], 1);
    let t = 5_000;
    const gw = new Gateway({
      keys: KEYS,
      providers: [flaky.p],
      now: () => t,
      sleep: async (ms) => void (t += ms),
      retry: { retries: 2, baseDelayMs: 40 },
      cacheTtlMs: 1000,
      log: (e) => logs.push(e),
    });
    await gw.handle(req());
    await gw.handle(req());
    await gw.handle(req('hi', 'large', 'sk-team-b')).catch(() => {});
    expect(logs).toEqual([
      { ts: 5_000, keyId: 'team-a', model: 'small', status: 200, provider: 'openai', cached: false, attempts: 2, latencyMs: 40 },
      { ts: 5_040, keyId: 'team-a', model: 'small', status: 200, provider: 'openai', cached: true, attempts: 0, latencyMs: 0 },
      { ts: 5_040, keyId: 'team-b', model: 'large', status: 403, code: 'model_not_allowed', cached: false, attempts: 0, latencyMs: 0 },
    ]);
  });

  it('never logs the raw API key', async () => {
    const logs: LogEntry[] = [];
    const { gw } = setup({ log: (e) => logs.push(e) });
    await gw.handle(req());
    await gw.handle(req('hi', 'small', 'sk-leaked-secret')).catch(() => {});
    const text = JSON.stringify(logs);
    expect(text).not.toContain('sk-team-a');
    expect(text).not.toContain('sk-leaked-secret');
    expect(logs[1]).toMatchObject({ keyId: null, status: 401 });
  });

  it('turns unexpected middleware errors into a logged 500', async () => {
    const logs: LogEntry[] = [];
    const broken: Middleware = () => {
      throw new TypeError('oops');
    };
    const { gw } = setup({ middlewares: [broken], log: (e) => logs.push(e) });
    await expect(gw.handle(req())).rejects.toMatchObject({ status: 500, code: 'internal_error' });
    expect(logs[0]).toMatchObject({ status: 500, code: 'internal_error', keyId: 'team-a' });
    expect(gw.usage('team-a').errors).toBe(1);
  });

  it('validates retry options', () => {
    expect(() => setup({ retry: { retries: -1, baseDelayMs: 10 } })).toThrow(RangeError);
  });
});
