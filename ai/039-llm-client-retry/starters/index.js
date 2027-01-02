// Write your solution here. Keep exported names and signatures.
// Given: the error a provider throws for an HTTP failure.
export class HttpError extends Error {
    status;
    retryAfterMs;
    constructor(status, message = `HTTP ${status}`, retryAfterMs) {
        super(message);
        this.status = status;
        this.retryAfterMs = retryAfterMs;
        this.name = 'HttpError';
    }
}
// Given (used from L2): thrown when one attempt takes longer than timeoutMs.
export class TimeoutError extends Error {
    constructor(ms) {
        super(`timed out after ${ms}ms`);
        this.name = 'TimeoutError';
    }
}
// Given: thrown when every attempt on every provider failed.
export class LlmUnavailableError extends Error {
    errors;
    constructor(errors) {
        super(`all providers failed (${errors.length} errors)`);
        this.errors = errors;
        this.name = 'LlmUnavailableError';
    }
}
// L1
export function isRetryable(err) {
    throw new Error('TODO');
}
export class ResilientLlmClient {
    constructor(opts) {
        throw new Error('TODO: implement ResilientLlmClient');
    }
    // L1
    backoffDelay(attempt) {
        throw new Error('TODO');
    }
    // L1 (L2 adds retry-after and timeouts; L3 adds fallback and the breaker)
    async complete(prompt) {
        throw new Error('TODO');
    }
    // L3
    breakerState(name) {
        throw new Error('TODO');
    }
}
