// Write your solution here. Keep exported names and signatures.

// Given: the error a provider throws for an HTTP failure.
export class HttpError extends Error {
  constructor(public readonly status: number, message = `HTTP ${status}`, public readonly retryAfterMs?: number) {
    super(message);
    this.name = 'HttpError';
  }
}

// Given (used from L2): thrown when one attempt takes longer than timeoutMs.
export class TimeoutError extends Error {
  constructor(ms: number) {
    super(`timed out after ${ms}ms`);
    this.name = 'TimeoutError';
  }
}

// Given: thrown when every attempt on every provider failed.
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
  // L2
  timeoutMs?: number;
  maxRetryAfterMs?: number;
  // L3
  now?: () => number;
  breaker?: { failureThreshold: number; cooldownMs: number };
}

export interface CompletionResult {
  text: string;
  provider: string;
  attempts: number;
}

export type BreakerState = 'closed' | 'open' | 'half-open';

// L1
export function isRetryable(err: unknown): boolean {
  throw new Error('TODO');
}

export class ResilientLlmClient {
  constructor(opts: ClientOptions) {
    throw new Error('TODO: implement ResilientLlmClient');
  }

  // L1
  backoffDelay(attempt: number): number {
    throw new Error('TODO');
  }

  // L1 (L2 adds retry-after and timeouts; L3 adds fallback and the breaker)
  async complete(prompt: string): Promise<CompletionResult> {
    throw new Error('TODO');
  }

  // L3
  breakerState(name: string): BreakerState {
    throw new Error('TODO');
  }
}
