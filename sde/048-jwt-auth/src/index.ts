// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.
// Use node:crypto (createHmac, timingSafeEqual, randomBytes, createHash).

export function base64urlEncode(input: string | Buffer): string {
  throw new Error('TODO');
}

export function base64urlDecode(input: string): Buffer {
  throw new Error('TODO');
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

export function signJwt(payload: JwtPayload, secret: string, options: SignOptions = {}): string {
  throw new Error('TODO');
}

export function verifyJwt(token: string, secret: string, options: VerifyOptions = {}): JwtPayload {
  throw new Error('TODO');
}

// ---------- L3 ----------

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

export class RefreshTokenService {
  constructor(options: RefreshTokenServiceOptions) {
    throw new Error('TODO');
  }

  issue(userId: string): IssuedRefreshToken {
    throw new Error('TODO');
  }

  rotate(token: string): IssuedRefreshToken {
    throw new Error('TODO');
  }

  revokeFamily(familyId: string): void {
    throw new Error('TODO');
  }
}
