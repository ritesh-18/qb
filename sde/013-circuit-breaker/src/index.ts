// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type CircuitState = 'closed' | 'open' | 'half-open';

// Provided so the tests can check for it.
export class CircuitOpenError extends Error {
  constructor(message = 'Circuit is open') {
    super(message);
    this.name = 'CircuitOpenError';
  }
}

export interface CircuitBreakerOptions {
  failureThreshold?: number; // default 5
  now?: () => number; // L2
  cooldownMs?: number; // L2
  halfOpenMaxCalls?: number; // L2
  failureRateThreshold?: number; // L3
  windowMs?: number; // L3
  minimumCalls?: number; // L3
  onStateChange?: (from: CircuitState, to: CircuitState) => void; // L3
}

export class CircuitBreaker {
  constructor(options: CircuitBreakerOptions = {}) {
    throw new Error('TODO: implement CircuitBreaker');
  }

  get state(): CircuitState {
    throw new Error('TODO');
  }

  execute<T>(fn: () => Promise<T>): Promise<T> {
    throw new Error('TODO');
  }
}
