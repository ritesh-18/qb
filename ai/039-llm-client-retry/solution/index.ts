export class HttpError extends Error {
  constructor(public readonly status: number, message = `HTTP ${status}`, public readonly retryAfterMs?: number) {
    super(message);
    this.name = 'HttpError';
  }
}

export class TimeoutError extends Error {
  constructor(ms: number) {
    super(`timed out after ${ms}ms`);
    this.name = 'TimeoutError';
  }
}

export class LlmUnavailableError extends Error {
  constructor(public readonly errors: Error[]) {
    super(`all providers failed (${errors.length} errors)`);
    this.name = 'LlmUnavailableError';
  }
}

export interface Provider {
  name: string;
  call(prompt: string, signal: AbortSignal): Promise<string>;
}

export interface ClientOptions {
  providers: Provider[];
  sleep: (ms: number) => Promise<void>;
  random?: () => number;
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  timeoutMs?: number;
  maxRetryAfterMs?: number;
  now?: () => number;
  breaker?: { failureThreshold: number; cooldownMs: number };
}

export interface CompletionResult {
  text: string;
  provider: string;
  attempts: number;
}

export type BreakerState = 'closed' | 'open' | 'half-open';

export function isRetryable(err: unknown): boolean {
  if (err instanceof TimeoutError) return true;
  if (err instanceof HttpError) return err.status === 408 || err.status === 429 || err.status >= 500;
  return false;
}

interface Breaker {
  failures: number;
  openedAt: number | null;
}

export class ResilientLlmClient {
  private readonly o: Required<Omit<ClientOptions, 'timeoutMs' | 'breaker'>> & Pick<ClientOptions, 'timeoutMs' | 'breaker'>;
  private readonly breakers = new Map<string, Breaker>();

  constructor(opts: ClientOptions) {
    if (opts.providers.length === 0) throw new RangeError('at least one provider is required');
    this.o = {
      random: Math.random,
      maxRetries: 3,
      baseDelayMs: 100,
      maxDelayMs: 10_000,
      maxRetryAfterMs: 60_000,
      now: Date.now,
      ...opts,
    };
    for (const p of opts.providers) this.breakers.set(p.name, { failures: 0, openedAt: null });
  }

  /** Equal jitter: half the capped exponential delay is fixed, half is random. */
  backoffDelay(attempt: number): number {
    const cap = Math.min(this.o.maxDelayMs, this.o.baseDelayMs * 2 ** attempt);
    return Math.floor(cap / 2 + this.o.random() * (cap / 2));
  }

  breakerState(name: string): BreakerState {
    const b = this.breakers.get(name);
    if (!b) throw new RangeError(`unknown provider: ${name}`);
    if (b.openedAt === null) return 'closed';
    return this.o.now() - b.openedAt >= this.o.breaker!.cooldownMs ? 'half-open' : 'open';
  }

  async complete(prompt: string): Promise<CompletionResult> {
    const errors: Error[] = [];
    let attempts = 0;

    for (const provider of this.o.providers) {
      const b = this.breakers.get(provider.name)!;
      const state = this.o.breaker ? this.breakerState(provider.name) : 'closed';
      if (state === 'open') {
        errors.push(new Error(`circuit open for ${provider.name}`));
        continue;
      }
      // Half-open allows a single trial call, with no retries.
      const maxAttempts = state === 'half-open' ? 1 : this.o.maxRetries + 1;

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        attempts++;
        try {
          const text = await this.attempt(provider, prompt);
          b.failures = 0;
          b.openedAt = null;
          return { text, provider: provider.name, attempts };
        } catch (e) {
          const err = e instanceof Error ? e : new Error(String(e));
          if (!isRetryable(err)) throw err; // a bad request fails the same way everywhere
          errors.push(err);

          if (this.o.breaker) {
            b.failures++;
            if (state === 'half-open' || b.failures >= this.o.breaker.failureThreshold) {
              b.openedAt = this.o.now();
              break; // stop hammering this provider, go to the next one
            }
          }
          if (attempt === maxAttempts - 1) break;

          const retryAfter = err instanceof HttpError ? err.retryAfterMs : undefined;
          if (retryAfter !== undefined) {
            if (retryAfter > this.o.maxRetryAfterMs) break; // too long: fall back instead of waiting
            await this.o.sleep(Math.max(0, retryAfter));
          } else {
            await this.o.sleep(this.backoffDelay(attempt));
          }
        }
      }
    }
    throw new LlmUnavailableError(errors);
  }

  private attempt(provider: Provider, prompt: string): Promise<string> {
    const controller = new AbortController();
    const { timeoutMs } = this.o;
    if (timeoutMs === undefined) return provider.call(prompt, controller.signal);

    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        controller.abort(); // tell the provider to stop the HTTP request
        reject(new TimeoutError(timeoutMs));
      }, timeoutMs);
      provider.call(prompt, controller.signal).then(
        (v) => { clearTimeout(timer); resolve(v); },
        (e) => { clearTimeout(timer); reject(e); },
      );
    });
  }
}
