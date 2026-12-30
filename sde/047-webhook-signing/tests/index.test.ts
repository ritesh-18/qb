import { describe, it, expect } from 'vitest';
import {
  sign,
  verify,
  createSignatureHeader,
  verifyHeader,
  WebhookVerificationError,
  WebhookVerifier,
} from '../src/index';

/** Runs fn and returns the WebhookVerificationError code it threw. */
function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof WebhookVerificationError) return e.code;
    throw e;
  }
  return 'no error';
}

const T = 1_700_000_000; // seconds
const atSec = (s: number) => () => s * 1000;
const body = JSON.stringify({ id: 'evt_1', type: 'payment.captured', amount: 49900 });

describe('L1 · HMAC sign and verify', () => {
  it('matches the standard HMAC-SHA256 test vector', () => {
    expect(sign('The quick brown fox jumps over the lazy dog', 'key')).toBe(
      'f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8',
    );
  });

  it('accepts a valid signature and rejects tampering or a wrong secret', () => {
    const sig = sign(body, 'whsec_1');
    expect(verify(body, sig, 'whsec_1')).toBe(true);
    expect(verify(body.replace('49900', '99'), sig, 'whsec_1')).toBe(false);
    expect(verify(body, sig, 'whsec_2')).toBe(false);
  });

  it('returns false (never throws) for malformed signatures', () => {
    const sig = sign(body, 's');
    expect(verify(body, '', 's')).toBe(false);
    expect(verify(body, sig.slice(0, 10), 's')).toBe(false);
    expect(verify(body, sig + '00', 's')).toBe(false);
    expect(verify(body, 'z'.repeat(64), 's')).toBe(false);
  });

  it('signs the exact bytes, including unicode', () => {
    const payload = '{"note":"₹500 paid"}';
    expect(verify(payload, sign(payload, 's'), 's')).toBe(true);
    expect(verify('{"note": "₹500 paid"}', sign(payload, 's'), 's')).toBe(false);
  });
});

describe('L2 · timestamped header and replay window', () => {
  it('builds a t=...,v1=... header over "timestamp.payload"', () => {
    expect(createSignatureHeader(body, 'k', T)).toBe(`t=${T},v1=${sign(`${T}.${body}`, 'k')}`);
  });

  it('accepts a fresh header and returns its timestamp', () => {
    const header = createSignatureHeader(body, 'k', T);
    expect(verifyHeader(body, header, 'k', { now: atSec(T + 10) })).toBe(T);
  });

  it('enforces the tolerance in both directions, inclusive at the edge', () => {
    const header = createSignatureHeader(body, 'k', T);
    expect(verifyHeader(body, header, 'k', { now: atSec(T + 300) })).toBe(T);
    expect(codeOf(() => verifyHeader(body, header, 'k', { now: atSec(T + 301) }))).toBe('timestamp');
    expect(codeOf(() => verifyHeader(body, header, 'k', { now: atSec(T - 301) }))).toBe('timestamp');
    expect(verifyHeader(body, header, 'k', { now: atSec(T + 60), toleranceSec: 60 })).toBe(T);
  });

  it('rejects malformed headers', () => {
    const sig = sign(`${T}.${body}`, 'k');
    expect(codeOf(() => verifyHeader(body, '', 'k', { now: atSec(T) }))).toBe('malformed');
    expect(codeOf(() => verifyHeader(body, `v1=${sig}`, 'k', { now: atSec(T) }))).toBe('malformed');
    expect(codeOf(() => verifyHeader(body, `t=${T}`, 'k', { now: atSec(T) }))).toBe('malformed');
    expect(codeOf(() => verifyHeader(body, `t=abc,v1=${sig}`, 'k', { now: atSec(T) }))).toBe('malformed');
  });

  it('rejects a wrong signature, and a moved timestamp', () => {
    const header = createSignatureHeader(body, 'k', T);
    expect(codeOf(() => verifyHeader(body, header, 'other', { now: atSec(T) }))).toBe('signature');
    // An attacker replays an old request with a fresh timestamp: the signature no longer matches.
    const moved = header.replace(`t=${T}`, `t=${T + 1000}`);
    expect(codeOf(() => verifyHeader(body, moved, 'k', { now: atSec(T + 1000) }))).toBe('signature');
  });

  it('a plain L1 signature over the body alone is not accepted', () => {
    const header = `t=${T},v1=${sign(body, 'k')}`;
    expect(codeOf(() => verifyHeader(body, header, 'k', { now: atSec(T) }))).toBe('signature');
  });
});

describe('L3 · key rotation and replay cache', () => {
  it('accepts any of several secrets during rotation', () => {
    const oldHeader = createSignatureHeader(body, 'old', T);
    const newHeader = createSignatureHeader(body, 'new', T);
    expect(verifyHeader(body, oldHeader, ['new', 'old'], { now: atSec(T) })).toBe(T);
    expect(verifyHeader(body, newHeader, ['new', 'old'], { now: atSec(T) })).toBe(T);
  });

  it('accepts a header carrying several v1 signatures and ignores other schemes', () => {
    const header = createSignatureHeader(body, ['old', 'new'], T);
    expect(header.split(',').filter((p) => p.startsWith('v1='))).toHaveLength(2);
    expect(verifyHeader(body, header, 'new', { now: atSec(T) })).toBe(T);
    expect(verifyHeader(body, `v0=deadbeef,${header}`, 'new', { now: atSec(T) })).toBe(T);
  });

  it('rejects the same event id twice', () => {
    const v = new WebhookVerifier({ secrets: ['k'], now: atSec(T) });
    const header = createSignatureHeader(body, 'k', T);
    v.verify(body, header, 'evt_1');
    expect(codeOf(() => v.verify(body, header, 'evt_1'))).toBe('replay');
    v.verify(body, header, 'evt_2');
  });

  it('forgets ids once the tolerance window has passed', () => {
    let now = T;
    const v = new WebhookVerifier({ secrets: ['k'], toleranceSec: 60, now: () => now * 1000 });
    v.verify(body, createSignatureHeader(body, 'k', T), 'a');
    v.verify(body, createSignatureHeader(body, 'k', T), 'b');
    expect(v.cacheSize()).toBe(2);
    now = T + 61;
    expect(v.cacheSize()).toBe(0);
  });

  it('does not record ids from requests that fail verification', () => {
    const v = new WebhookVerifier({ secrets: ['k'], now: atSec(T) });
    const forged = createSignatureHeader(body, 'attacker', T);
    expect(codeOf(() => v.verify(body, forged, 'evt_9'))).toBe('signature');
    v.verify(body, createSignatureHeader(body, 'k', T), 'evt_9'); // still accepted
    expect(v.cacheSize()).toBe(1);
  });

  it('supports adding and retiring secrets', () => {
    const v = new WebhookVerifier({ secrets: ['old'], now: atSec(T) });
    v.addSecret('new');
    v.verify(body, createSignatureHeader(body, 'new', T), 'e1');
    v.removeSecret('old');
    expect(codeOf(() => v.verify(body, createSignatureHeader(body, 'old', T), 'e2'))).toBe('signature');
    expect(() => v.removeSecret('new')).toThrow(/last secret/);
    expect(() => new WebhookVerifier({ secrets: [] })).toThrow(/secret/);
  });
});
