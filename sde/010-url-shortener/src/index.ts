// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// L2
export class InvalidUrlError extends Error {
  override name = 'InvalidUrlError';
}
export class InvalidAliasError extends Error {
  override name = 'InvalidAliasError';
}
export class AliasTakenError extends Error {
  override name = 'AliasTakenError';
}
// L3
export class RateLimitError extends Error {
  override name = 'RateLimitError';
  constructor(public readonly retryAfterMs: number) {
    super(`rate limit exceeded, retry after ${retryAfterMs}ms`);
  }
}

export function encodeBase62(n: number): string {
  throw new Error('TODO');
}

export function decodeBase62(s: string): number {
  throw new Error('TODO');
}

export interface UrlShortenerOptions {
  startCounter?: number;
  now?: () => number; // L3
  rateLimit?: { max: number; windowMs: number }; // L3
}

export interface ShortenOptions {
  alias?: string; // L2
  userId?: string; // L3
  ttlMs?: number; // L3
}

export class UrlShortener {
  constructor(options: UrlShortenerOptions = {}) {
    throw new Error('TODO: implement UrlShortener');
  }

  shorten(url: string, opts: ShortenOptions = {}): string {
    throw new Error('TODO');
  }

  resolve(code: string): string | undefined {
    throw new Error('TODO');
  }

  // L3
  clicks(code: string): Record<string, number> {
    throw new Error('TODO');
  }
}
