import { describe, it, expect } from 'vitest';
import { setup, MINUTE, PASSWORD } from '../tests/helpers';

function loggedIn(token?: string) {
  const ctx = setup();
  ctx.auth.register('asha@example.in', PASSWORD);
  const res = ctx.auth.login('asha@example.in', PASSWORD, token);
  if (!res.ok) throw new Error('login failed');
  return { ...ctx, token: res.token, userId: res.userId };
}

describe('checks: login replaces the session token', () => {
  it('logging in from a guest session issues a brand-new token', () => {
    const ctx = setup();
    ctx.auth.register('asha@example.in', PASSWORD);
    const guest = ctx.auth.startGuestSession();
    const res = ctx.auth.login('asha@example.in', PASSWORD, guest);
    if (!res.ok) throw new Error('login failed');
    expect(res.token).not.toBe(guest);
  });

  it('the guest token no longer works after login', () => {
    const ctx = setup();
    ctx.auth.register('asha@example.in', PASSWORD);
    const guest = ctx.auth.startGuestSession();
    ctx.auth.login('asha@example.in', PASSWORD, guest);
    expect(ctx.auth.validate(guest)).toBeNull();
  });
});

describe('checks: changing the password logs out other devices', () => {
  it('other sessions of the user are ended, the current one stays', () => {
    const ctx = loggedIn();
    const phone = ctx.auth.login('asha@example.in', PASSWORD);
    if (!phone.ok) throw new Error('login failed');
    ctx.auth.changePassword(ctx.token, PASSWORD, 'newpass2026');
    expect(ctx.auth.validate(phone.token)).toBeNull();
    expect(ctx.auth.validate(ctx.token)).not.toBeNull();
  });

  it('does not touch sessions of other users', () => {
    const ctx = loggedIn();
    ctx.auth.register('ravi@example.in', PASSWORD);
    const ravi = ctx.auth.login('ravi@example.in', PASSWORD);
    if (!ravi.ok) throw new Error('login failed');
    ctx.auth.changePassword(ctx.token, PASSWORD, 'newpass2026');
    expect(ctx.auth.validate(ravi.token)).not.toBeNull();
  });

  it('the old password stops working and the new one works', () => {
    const ctx = loggedIn();
    ctx.auth.changePassword(ctx.token, PASSWORD, 'newpass2026');
    expect(ctx.auth.login('asha@example.in', PASSWORD).ok).toBe(false);
    expect(ctx.auth.login('asha@example.in', 'newpass2026').ok).toBe(true);
  });
});

describe('checks: earlier fixes hold up', () => {
  it('a session lasts the configured number of seconds, not milliseconds', () => {
    const ctx = loggedIn();
    const s = ctx.auth.validate(ctx.token)!;
    expect(s.expiresAt - s.createdAt).toBe(30 * MINUTE);
  });

  it('a session is invalid one millisecond after expiry and valid one before', () => {
    const ctx = loggedIn();
    ctx.advance(30 * MINUTE - 1);
    expect(ctx.auth.validate(ctx.token)).not.toBeNull();
    ctx.advance(1);
    expect(ctx.auth.validate(ctx.token)).toBeNull();
  });

  it('failures are counted per account, across email casing', () => {
    const ctx = setup();
    ctx.auth.register('asha@example.in', PASSWORD);
    for (let i = 0; i < 5; i++) ctx.auth.login('ASHA@example.in', 'wrong1234');
    expect(ctx.auth.login('asha@example.in', PASSWORD)).toEqual({ ok: false, reason: 'locked' });
  });
});
