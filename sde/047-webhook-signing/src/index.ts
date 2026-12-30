// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.
// Use node:crypto (createHmac, timingSafeEqual).

/** HMAC-SHA256 of the payload, as lowercase hex. */
export function sign(payload: string, secret: string): string {
  throw new Error('TODO');
}

/** Constant-time check that `signature` is the HMAC of `payload`. Never throws. */
export function verify(payload: string, signature: string, secret: string): boolean {
  throw new Error('TODO');
}

// ---------- L2 ----------

export type VerificationErrorCode = 'malformed' | 'timestamp' | 'signature' | 'replay';

export class WebhookVerificationError extends Error {
  constructor(readonly code: VerificationErrorCode, message: string) {
    super(message);
    this.name = 'WebhookVerificationError';
  }
}

export interface VerifyOptions {
  toleranceSec?: number; // default 300
  now?: () => number; // milliseconds, like Date.now
}

/** t=<unix seconds>,v1=<hex>[,v1=<hex>...] (an array of secrets is L3). */
export function createSignatureHeader(payload: string, secret: string | string[], timestampSec: number): string {
  throw new Error('TODO');
}

/** Throws WebhookVerificationError, or returns the signed timestamp (seconds). */
export function verifyHeader(
  payload: string,
  header: string,
  secret: string | string[], // an array is L3
  options: VerifyOptions = {},
): number {
  throw new Error('TODO');
}

// ---------- L3 ----------

export interface WebhookVerifierOptions {
  secrets: string[];
  toleranceSec?: number;
  now?: () => number;
}

export class WebhookVerifier {
  constructor(options: WebhookVerifierOptions) {
    throw new Error('TODO');
  }

  addSecret(secret: string): void {
    throw new Error('TODO');
  }

  removeSecret(secret: string): void {
    throw new Error('TODO');
  }

  verify(payload: string, header: string, eventId: string): void {
    throw new Error('TODO');
  }

  cacheSize(): number {
    throw new Error('TODO');
  }
}
