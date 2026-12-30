import { createHmac, timingSafeEqual } from 'node:crypto';

export const SIGNATURE_HEADER = 'x-webhook-signature';
export const DEFAULT_TOLERANCE_SEC = 300;

export class SignatureError extends Error {
  override name = 'SignatureError';
}

/** HMAC-SHA256 over "<timestamp>.<raw body>", hex encoded. */
export function computeSignature(secret: string, timestampSec: number, body: string): string {
  return createHmac('sha256', secret).update(`${timestampSec}.${body}`).digest('hex');
}

/** "t=1767225600,v1=<sig>[,v1=<sig for the next secret>...]" */
export function signatureHeader(secrets: string[], timestampSec: number, body: string): string {
  const sigs = secrets.map((s) => `v1=${computeSignature(s, timestampSec, body)}`);
  return [`t=${timestampSec}`, ...sigs].join(',');
}

export interface ParsedSignature {
  timestamp: number;
  signatures: string[];
}

export function parseSignatureHeader(header: string): ParsedSignature {
  const fields = new Map<string, string[]>();
  for (const part of header.split(',')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    fields.set(key, [...(fields.get(key) ?? []), value]);
  }
  return { timestamp: Number(fields.get('t')?.[0]), signatures: fields.get('v1') ?? [] };
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Throws SignatureError unless `header` holds a valid signature of `rawBody`
 * made with `secret`, with a timestamp within `toleranceSec` of now (in
 * either direction). The tolerance is what stops replay attacks.
 */
export function verifySignature(
  header: string,
  secret: string,
  rawBody: string,
  nowSec: number,
  toleranceSec = DEFAULT_TOLERANCE_SEC,
): void {
  const { timestamp, signatures } = parseSignatureHeader(header);
  if (!Number.isFinite(timestamp) || signatures.length === 0) {
    throw new SignatureError('malformed signature header');
  }
  if (Math.abs(nowSec - timestamp) > toleranceSec) {
    throw new SignatureError('timestamp outside the tolerance window');
  }
  const expected = computeSignature(secret, timestamp, rawBody);
  if (!signatures.some((s) => safeEqual(s, expected))) {
    throw new SignatureError('no matching signature');
  }
}
