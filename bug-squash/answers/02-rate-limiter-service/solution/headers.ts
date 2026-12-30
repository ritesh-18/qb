import type { Decision } from './sliding-window';

/**
 * Standard rate-limit response headers. Retry-After is in whole seconds
 * (RFC 9110), rounded up so clients never retry too early.
 */
export function rateLimitHeaders(d: Decision): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(d.limit),
    'X-RateLimit-Remaining': String(d.remaining),
    'X-RateLimit-Reset': String(Math.ceil(d.resetAt / 1000)),
  };
  if (!d.allowed) headers['Retry-After'] = String(Math.ceil(d.retryAfterMs / 1000));
  return headers;
}
