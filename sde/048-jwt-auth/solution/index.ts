import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export function base64urlEncode(input: string | Buffer): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64urlDecode(input: string): Buffer {
  if (!/^[A-Za-z0-9_-]*$/.test(input) || input.length % 4 === 1) {
    throw new JwtError('malformed', 'invalid base64url');
  }
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(b64 + '='.repeat((4 - (b64.length % 4)) % 4), 'base64');
}

export type JwtErrorCode = 'malformed' | 'unsupported_alg' | 'invalid_signature' | 'expired' | 'not_before' | 'invalid_iat';

export class JwtError extends Error {
  constructor(readonly code: JwtErrorCode, message: string) {
    super(message);
    this.name = 'JwtError';
  }
}

export interface JwtPayload {
  [claim: string]: unknown;
  sub?: string;
  exp?: number;
  nbf?: number;
  iat?: number;
}

export interface SignOptions {
  expiresInSec?: number; // L2
  now?: () => number; // L2, milliseconds
}

export interface VerifyOptions {
  now?: () => number; // L2, milliseconds
  clockSkewSec?: number; // L2, default 0
}

function hmac(data: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(data).digest();
}

export function signJwt(payload: JwtPayload, secret: string, options: SignOptions = {}): string {
  const body: JwtPayload = { ...payload };
  if (options.expiresInSec !== undefined) {
    const iat = Math.floor((options.now ?? Date.now)() / 1000);
    body.iat = iat;
    body.exp = iat + options.expiresInSec;
  }
  const head = base64urlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const pay = base64urlEncode(JSON.stringify(body));
  return `${head}.${pay}.${base64urlEncode(hmac(`${head}.${pay}`, secret))}`;
}

function parseJson(part: string): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(base64urlDecode(part).toString('utf8'));
  } catch {
    throw new JwtError('malformed', 'segment is not valid JSON');
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new JwtError('malformed', 'segment is not a JSON object');
  }
  return value as Record<string, unknown>;
}

export function verifyJwt(token: string, secret: string, options: VerifyOptions = {}): JwtPayload {
  if (typeof token !== 'string') throw new JwtError('malformed', 'token must be a string');
  const parts = token.split('.');
  if (parts.length !== 3) throw new JwtError('malformed', 'expected three segments');
  const [head, pay, sig] = parts as [string, string, string];

  // Decide the algorithm ourselves. Never let the token pick it ("alg": "none" attack).
  const header = parseJson(head);
  if (header.alg !== 'HS256') throw new JwtError('unsupported_alg', `alg ${String(header.alg)} is not allowed`);

  const given = base64urlDecode(sig);
  const expected = hmac(`${head}.${pay}`, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new JwtError('invalid_signature', 'signature does not match');
  }

  const payload = parseJson(pay) as JwtPayload;
  for (const claim of ['exp', 'nbf', 'iat'] as const) {
    if (payload[claim] !== undefined && typeof payload[claim] !== 'number') {
      throw new JwtError('malformed', `${claim} must be a number`);
    }
  }
  const now = Math.floor((options.now ?? Date.now)() / 1000);
  const skew = options.clockSkewSec ?? 0;
  if (payload.exp !== undefined && now >= payload.exp + skew) throw new JwtError('expired', 'token has expired');
  if (payload.nbf !== undefined && now < payload.nbf - skew) throw new JwtError('not_before', 'token not yet valid');
  if (payload.iat !== undefined && payload.iat > now + skew) throw new JwtError('invalid_iat', 'issued in the future');
  return payload;
}

// ---------- L3: refresh token rotation ----------

export type RefreshErrorCode = 'invalid' | 'expired' | 'reuse_detected' | 'revoked';

export class RefreshTokenError extends Error {
  constructor(readonly code: RefreshErrorCode, message: string) {
    super(message);
    this.name = 'RefreshTokenError';
  }
}

export interface IssuedRefreshToken {
  token: string;
  familyId: string;
  userId: string;
  expiresAt: number; // ms
}

export interface RefreshTokenServiceOptions {
  ttlSec: number;
  now?: () => number;
  generateToken?: () => string;
}

interface TokenRecord {
  familyId: string;
  userId: string;
  expiresAt: number;
  used: boolean;
}

export class RefreshTokenService {
  // Keyed by a hash of the token: a leaked database dump can't be replayed.
  private readonly tokens = new Map<string, TokenRecord>();
  private readonly revoked = new Set<string>();
  private readonly ttlMs: number;
  private readonly now: () => number;
  private readonly generate: () => string;
  private familyCounter = 0;

  constructor(options: RefreshTokenServiceOptions) {
    this.ttlMs = options.ttlSec * 1000;
    this.now = options.now ?? Date.now;
    this.generate = options.generateToken ?? (() => randomBytes(32).toString('base64url'));
  }

  issue(userId: string): IssuedRefreshToken {
    return this.mint(userId, `fam-${++this.familyCounter}`);
  }

  rotate(token: string): IssuedRefreshToken {
    const rec = this.tokens.get(hash(token));
    if (!rec) throw new RefreshTokenError('invalid', 'unknown refresh token');
    if (this.revoked.has(rec.familyId)) throw new RefreshTokenError('revoked', 'token family has been revoked');
    if (rec.used) {
      // An old token came back: either the client or an attacker has a stolen copy. Kill the whole family.
      this.revoked.add(rec.familyId);
      throw new RefreshTokenError('reuse_detected', 'refresh token reuse detected; family revoked');
    }
    if (this.now() >= rec.expiresAt) throw new RefreshTokenError('expired', 'refresh token expired');
    rec.used = true;
    return this.mint(rec.userId, rec.familyId);
  }

  revokeFamily(familyId: string): void {
    this.revoked.add(familyId);
  }

  private mint(userId: string, familyId: string): IssuedRefreshToken {
    const token = this.generate();
    const expiresAt = this.now() + this.ttlMs;
    this.tokens.set(hash(token), { familyId, userId, expiresAt, used: false });
    return { token, familyId, userId, expiresAt };
  }
}

function hash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
