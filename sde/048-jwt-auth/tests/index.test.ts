import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';
import {
  base64urlEncode,
  base64urlDecode,
  signJwt,
  verifyJwt,
  JwtError,
  RefreshTokenService,
  RefreshTokenError,
} from '../src/index';

/** Returns the `code` of the JwtError / RefreshTokenError thrown by fn. */
function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof JwtError || e instanceof RefreshTokenError) return e.code;
    throw e;
  }
  return 'no error';
}

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const NOW = 1_700_000_000;
const at = (sec: number) => () => sec * 1000;

describe('L1 · HS256 sign and verify', () => {
  it('base64url has no padding and uses - and _', () => {
    expect(base64urlEncode(Buffer.from([0xfb, 0xff, 0xfe]))).toBe('-__-');
    expect(base64urlEncode('hi')).toBe('aGk');
    expect(base64urlDecode('aGk').toString()).toBe('hi');
    expect([...base64urlDecode('-__-')]).toEqual([0xfb, 0xff, 0xfe]);
  });

  it('produces the well-known jwt.io example token', () => {
    const token = signJwt({ sub: '1234567890', name: 'John Doe', iat: 1516239022 }, 'your-256-bit-secret');
    expect(token).toBe(
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c',
    );
  });

  it('round-trips a payload', () => {
    const token = signJwt({ sub: 'user-7', role: 'admin' }, 's3cret');
    expect(verifyJwt(token, 's3cret')).toEqual({ sub: 'user-7', role: 'admin' });
  });

  it('rejects a tampered payload or a wrong secret', () => {
    const token = signJwt({ sub: 'user-7', role: 'viewer' }, 's3cret');
    const [h, , s] = token.split('.');
    const forged = `${h}.${b64({ sub: 'user-7', role: 'admin' })}.${s}`;
    expect(codeOf(() => verifyJwt(forged, 's3cret'))).toBe('invalid_signature');
    expect(codeOf(() => verifyJwt(token, 'other'))).toBe('invalid_signature');
  });

  it('rejects alg "none" and other algorithms', () => {
    const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: 'admin' })}.`;
    expect(codeOf(() => verifyJwt(none, 's3cret'))).toBe('unsupported_alg');
    const rs = `${b64({ alg: 'RS256' })}.${b64({ sub: 'x' })}.abc`;
    expect(codeOf(() => verifyJwt(rs, 's3cret'))).toBe('unsupported_alg');
  });

  it('rejects malformed tokens', () => {
    expect(codeOf(() => verifyJwt('abc', 's'))).toBe('malformed');
    expect(codeOf(() => verifyJwt('a.b.c.d', 's'))).toBe('malformed');
    expect(codeOf(() => verifyJwt('!!!.e30.x', 's'))).toBe('malformed');
    expect(codeOf(() => verifyJwt(`${base64urlEncode('not json')}.e30.x`, 's'))).toBe('malformed');
    // A correctly signed token whose payload is an array, not an object.
    const head = b64({ alg: 'HS256', typ: 'JWT' });
    const pay = b64([1, 2]);
    const sig = createHmac('sha256', 's').update(`${head}.${pay}`).digest('base64url');
    expect(codeOf(() => verifyJwt(`${head}.${pay}.${sig}`, 's'))).toBe('malformed');
  });
});

describe('L2 · exp, nbf, iat and clock skew', () => {
  it('signJwt with expiresInSec sets iat and exp from the clock', () => {
    const token = signJwt({ sub: 'u' }, 'k', { expiresInSec: 900, now: at(NOW) });
    expect(verifyJwt(token, 'k', { now: at(NOW) })).toEqual({ sub: 'u', iat: NOW, exp: NOW + 900 });
  });

  it('a token is expired exactly at exp', () => {
    const token = signJwt({ sub: 'u', exp: NOW + 60 }, 'k');
    expect(verifyJwt(token, 'k', { now: at(NOW + 59) }).sub).toBe('u');
    expect(codeOf(() => verifyJwt(token, 'k', { now: at(NOW + 60) }))).toBe('expired');
  });

  it('nbf blocks early use', () => {
    const token = signJwt({ sub: 'u', nbf: NOW + 30 }, 'k');
    expect(codeOf(() => verifyJwt(token, 'k', { now: at(NOW + 29) }))).toBe('not_before');
    expect(verifyJwt(token, 'k', { now: at(NOW + 30) }).sub).toBe('u');
  });

  it('rejects an iat in the future', () => {
    const token = signJwt({ sub: 'u', iat: NOW + 120 }, 'k');
    expect(codeOf(() => verifyJwt(token, 'k', { now: at(NOW) }))).toBe('invalid_iat');
  });

  it('clock skew gives leeway on all three claims', () => {
    const opts = { now: at(NOW), clockSkewSec: 30 };
    expect(verifyJwt(signJwt({ exp: NOW - 10 }, 'k'), 'k', opts)).toEqual({ exp: NOW - 10 });
    expect(verifyJwt(signJwt({ nbf: NOW + 10 }, 'k'), 'k', opts)).toEqual({ nbf: NOW + 10 });
    expect(verifyJwt(signJwt({ iat: NOW + 10 }, 'k'), 'k', opts)).toEqual({ iat: NOW + 10 });
    expect(codeOf(() => verifyJwt(signJwt({ exp: NOW - 30 }, 'k'), 'k', opts))).toBe('expired');
  });

  it('rejects non-numeric time claims', () => {
    const token = signJwt({ exp: 'tomorrow' as unknown as number }, 'k');
    expect(codeOf(() => verifyJwt(token, 'k', { now: at(NOW) }))).toBe('malformed');
  });
});

describe('L3 · refresh token rotation with reuse detection', () => {
  function service(start = NOW * 1000) {
    let now = start;
    let n = 0;
    const svc = new RefreshTokenService({ ttlSec: 3600, now: () => now, generateToken: () => `rt-${++n}` });
    return { svc, advance: (ms: number) => void (now += ms) };
  }

  it('issues a token and rotates it into a new one in the same family', () => {
    const { svc } = service();
    const first = svc.issue('user-1');
    expect(first).toEqual({ token: 'rt-1', familyId: expect.any(String), userId: 'user-1', expiresAt: NOW * 1000 + 3_600_000 });
    const second = svc.rotate(first.token);
    expect(second.token).toBe('rt-2');
    expect(second.familyId).toBe(first.familyId);
    expect(svc.rotate(second.token).token).toBe('rt-3');
  });

  it('separate logins get separate families', () => {
    const { svc } = service();
    expect(svc.issue('u').familyId).not.toBe(svc.issue('u').familyId);
  });

  it('reusing an old token revokes the whole family', () => {
    const { svc } = service();
    const t1 = svc.issue('user-1');
    const t2 = svc.rotate(t1.token); // the real client rotates
    expect(codeOf(() => svc.rotate(t1.token))).toBe('reuse_detected'); // an attacker replays the old one
    expect(codeOf(() => svc.rotate(t2.token))).toBe('revoked'); // the newest token is dead too
  });

  it('other families of the same user are unaffected by a reuse', () => {
    const { svc } = service();
    const laptop = svc.issue('u');
    const phone = svc.issue('u');
    svc.rotate(laptop.token);
    codeOf(() => svc.rotate(laptop.token));
    expect(svc.rotate(phone.token).token).toBeTruthy();
  });

  it('rejects unknown and expired tokens', () => {
    const { svc, advance } = service();
    expect(codeOf(() => svc.rotate('nope'))).toBe('invalid');
    const t = svc.issue('u');
    advance(3_600_000);
    expect(codeOf(() => svc.rotate(t.token))).toBe('expired');
  });

  it('revokeFamily logs a session out', () => {
    const { svc } = service();
    const t = svc.issue('u');
    svc.revokeFamily(t.familyId);
    expect(codeOf(() => svc.rotate(t.token))).toBe('revoked');
  });
});
