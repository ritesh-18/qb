import { createHmac, timingSafeEqual } from 'node:crypto';

/** HMAC-SHA256 of the payload, as lowercase hex. */
export function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
}

const HEX64 = /^[0-9a-fA-F]{64}$/;

/** Constant-time check that `signature` is the HMAC of `payload`. Never throws. */
export function verify(payload: string, signature: string, secret: string): boolean {
  if (typeof signature !== 'string' || !HEX64.test(signature)) return false;
  const expected = Buffer.from(sign(payload, secret), 'hex');
  const given = Buffer.from(signature, 'hex');
  // Both are 32 bytes here; timingSafeEqual throws if lengths differ.
  return timingSafeEqual(expected, given);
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
  toleranceSec?: number;
  now?: () => number; // milliseconds, like Date.now
}

/** Header format: t=<unix seconds>,v1=<hex>[,v1=<hex>...]. The signed string is `${t}.${payload}`. */
export function createSignatureHeader(payload: string, secret: string | string[], timestampSec: number): string {
  const secrets = Array.isArray(secret) ? secret : [secret];
  const sigs = secrets.map((s) => `v1=${sign(`${timestampSec}.${payload}`, s)}`);
  return [`t=${timestampSec}`, ...sigs].join(',');
}

function parseHeader(header: string): { t: number; v1: string[] } {
  let t: number | undefined;
  const v1: string[] = [];
  for (const part of (header ?? '').split(',')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    if (key === 't') {
      if (!/^\d+$/.test(value)) throw new WebhookVerificationError('malformed', 'timestamp is not a number');
      t = Number(value);
    } else if (key === 'v1') {
      v1.push(value);
    } // other schemes (v0, ...) are ignored
  }
  if (t === undefined) throw new WebhookVerificationError('malformed', 'missing timestamp');
  if (v1.length === 0) throw new WebhookVerificationError('malformed', 'missing v1 signature');
  return { t, v1 };
}

/** Throws WebhookVerificationError, or returns the signed timestamp (seconds). */
export function verifyHeader(
  payload: string,
  header: string,
  secret: string | string[],
  options: VerifyOptions = {},
): number {
  const { t, v1 } = parseHeader(header);
  const secrets = Array.isArray(secret) ? secret : [secret];
  const signed = `${t}.${payload}`;
  // Check the signature first: an unauthenticated request learns nothing about our clock.
  const ok = secrets.some((s) => v1.some((sig) => verify(signed, sig, s)));
  if (!ok) throw new WebhookVerificationError('signature', 'no matching signature');
  const tolerance = options.toleranceSec ?? 300;
  const nowSec = Math.floor((options.now ?? Date.now)() / 1000);
  if (Math.abs(nowSec - t) > tolerance) {
    throw new WebhookVerificationError('timestamp', `timestamp outside the ${tolerance}s tolerance`);
  }
  return t;
}

// ---------- L3 ----------

export interface WebhookVerifierOptions {
  secrets: string[];
  toleranceSec?: number;
  now?: () => number;
}

export class WebhookVerifier {
  private secrets: string[];
  private readonly toleranceSec: number;
  private readonly now: () => number;
  private readonly seen = new Map<string, number>(); // eventId -> forget after (seconds)

  constructor(options: WebhookVerifierOptions) {
    if (!options.secrets?.length) throw new Error('at least one secret is required');
    this.secrets = [...options.secrets];
    this.toleranceSec = options.toleranceSec ?? 300;
    this.now = options.now ?? Date.now;
  }

  addSecret(secret: string): void {
    if (!this.secrets.includes(secret)) this.secrets.push(secret);
  }

  removeSecret(secret: string): void {
    if (this.secrets.length === 1 && this.secrets[0] === secret) {
      throw new Error('cannot remove the last secret');
    }
    this.secrets = this.secrets.filter((s) => s !== secret);
  }

  verify(payload: string, header: string, eventId: string): void {
    const t = verifyHeader(payload, header, this.secrets, { toleranceSec: this.toleranceSec, now: this.now });
    const nowSec = Math.floor(this.now() / 1000);
    this.purge(nowSec);
    if (this.seen.has(eventId)) throw new WebhookVerificationError('replay', `event ${eventId} already seen`);
    // After the tolerance window the timestamp check rejects a replay anyway, so we can forget the id.
    this.seen.set(eventId, t + this.toleranceSec);
  }

  cacheSize(): number {
    this.purge(Math.floor(this.now() / 1000));
    return this.seen.size;
  }

  private purge(nowSec: number): void {
    for (const [id, until] of this.seen) if (until < nowSec) this.seen.delete(id);
  }
}
