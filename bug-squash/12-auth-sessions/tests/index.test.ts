import { describe, it, expect } from 'vitest';
import { AuthError, hashPassword, verifyPassword, isStrongEnough } from '../src/index';
import { setup, MINUTE, PASSWORD } from './helpers';

describe('passwords', () => {
  it('verifies the right password and rejects a wrong one', () => {
    const stored = hashPassword(PASSWORD, 'salt1');
    expect(stored.startsWith('scrypt$salt1$')).toBe(true);
    expect(verifyPassword(PASSWORD, stored)).toBe(true);
    expect(verifyPassword('chai4never', stored)).toBe(false);
  });

  it('rejects malformed stored hashes', () => {
    expect(verifyPassword(PASSWORD, 'md5$abc')).toBe(false);
  });

  it('requires 8+ characters with a letter and a digit', () => {
    expect(isStrongEnough('password')).toBe(false);
    expect(isStrongEnough('pass12')).toBe(false);
    expect(isStrongEnough('mumbai2026')).toBe(true);
  });
});

describe('registration', () => {
  it('rejects weak passwords', () => {
    const { auth } = setup();
    expect(() => auth.register('ravi@example.in', 'short')).toThrow(AuthError);
  });

  it('rejects a second account for the same email, whatever the case', () => {
    const { auth } = setup();
    auth.register('ravi@example.in', PASSWORD);
    expect(() => auth.register('Ravi@Example.in', PASSWORD)).toThrow(/already registered/);
  });
});

describe('login', () => {
  it('logs in with the right password and returns a valid session', () => {
    const { auth } = setup();
    const user = auth.register('asha@example.in', PASSWORD);
    const res = auth.login('asha@example.in', PASSWORD);
    expect(res).toEqual({ ok: true, token: 'tok_1', userId: user.id });
    expect(auth.validate('tok_1')?.userId).toBe(user.id);
  });

  it('accepts the email in any case, as typed on a phone keyboard', () => {
    const { auth } = setup();
    auth.register('asha@example.in', PASSWORD);
    const res = auth.login('Asha@Example.in ', PASSWORD);
    expect(res.ok).toBe(true);
  });

  it('rejects a wrong password without revealing whether the email exists', () => {
    const { auth } = setup();
    auth.register('asha@example.in', PASSWORD);
    expect(auth.login('asha@example.in', 'wrong1234')).toEqual({ ok: false, reason: 'invalid_credentials' });
    expect(auth.login('nobody@example.in', PASSWORD)).toEqual({ ok: false, reason: 'invalid_credentials' });
  });
});

describe('lockout', () => {
  it('locks the account after 5 failures in a row, for 15 minutes', () => {
    const { auth, advance } = setup();
    auth.register('asha@example.in', PASSWORD);
    for (let i = 0; i < 5; i++) auth.login('asha@example.in', 'wrong1234');
    expect(auth.login('asha@example.in', PASSWORD)).toEqual({ ok: false, reason: 'locked' });
    advance(15 * MINUTE);
    expect(auth.login('asha@example.in', PASSWORD).ok).toBe(true);
  });

  it('a successful login starts the failure count again', () => {
    const { auth } = setup();
    auth.register('asha@example.in', PASSWORD);
    for (let i = 0; i < 4; i++) auth.login('asha@example.in', 'wrong1234');
    expect(auth.login('asha@example.in', PASSWORD).ok).toBe(true);
    // a typo later in the day must not lock her out
    auth.login('asha@example.in', 'wrong1234');
    expect(auth.login('asha@example.in', PASSWORD).ok).toBe(true);
  });
});

describe('sessions', () => {
  it('a session is still valid 20 minutes after login', () => {
    const { auth, advance } = setup();
    auth.register('asha@example.in', PASSWORD);
    const res = auth.login('asha@example.in', PASSWORD);
    if (!res.ok) throw new Error('login failed');
    advance(20 * MINUTE);
    expect(auth.validate(res.token)).not.toBeNull();
  });

  it('a session ends exactly 30 minutes after login', () => {
    const { auth, advance } = setup({ sessionTtlSeconds: 1800 });
    auth.register('asha@example.in', PASSWORD);
    const res = auth.login('asha@example.in', PASSWORD);
    if (!res.ok) throw new Error('login failed');
    const session = auth.validate(res.token)!;
    advance(session.expiresAt - session.createdAt);
    expect(auth.validate(res.token)).toBeNull();
  });

  it('logout ends the session', () => {
    const { auth } = setup();
    auth.register('asha@example.in', PASSWORD);
    const res = auth.login('asha@example.in', PASSWORD);
    if (!res.ok) throw new Error('login failed');
    auth.logout(res.token);
    expect(auth.validate(res.token)).toBeNull();
  });

  it('unknown tokens are invalid', () => {
    const { auth } = setup();
    expect(auth.validate('tok_999')).toBeNull();
  });
});
