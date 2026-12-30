import { describe, it, expect, vi } from 'vitest';
import { NotificationService, TemplateError, type NotificationOptions, type Channel } from '../src/index';

const HOUR = 3_600_000;
const NOON = Date.UTC(2026, 0, 1, 12);

function fakeClock(start = NOON) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; }, set: (ms: number) => { t = ms; } };
}

function setup(extra: Partial<NotificationOptions> = {}) {
  const sent: Array<[Channel, string, string]> = [];
  const ok = (ch: Channel) => vi.fn(async (to: string, msg: string) => { sent.push([ch, to, msg]); });
  const senders = { email: ok('email'), sms: ok('sms'), push: ok('push') };
  const clock = fakeClock();
  const sleeps: number[] = [];
  const svc = new NotificationService({
    senders,
    now: clock.now,
    sleep: async (ms) => { sleeps.push(ms); },
    ...extra,
  });
  svc.addUser({ id: 'u1', email: 'asha@example.com', phone: '+919800000000', pushToken: 'tok-1' });
  svc.addUser({ id: 'u2', email: 'ben@example.com' }); // no phone, no push
  svc.registerTemplate('otp', { sms: 'Your OTP is {{code}}', email: 'OTP: {{ code }} for {{name}}', push: 'OTP {{code}}' });
  svc.registerTemplate('promo', { email: 'Hi {{name}}, 20% off today' });
  return { svc, senders, sent, clock, sleeps };
}

describe('L1 · send through one channel with templates', () => {
  it('renders the template and sends to the right address', async () => {
    const { svc, sent } = setup();
    const r = await svc.send({ userId: 'u1', template: 'otp', channel: 'sms', data: { code: 4821 } });
    expect(r).toEqual({ status: 'sent', channel: 'sms', attempts: [{ channel: 'sms', ok: true }], skipped: [] });
    expect(sent).toEqual([['sms', '+919800000000', 'Your OTP is 4821']]);
  });

  it('render allows spaces in placeholders and throws on missing values', () => {
    const { svc } = setup();
    expect(svc.render('otp', 'email', { code: 1, name: 'Asha' })).toBe('OTP: 1 for Asha');
    expect(() => svc.render('otp', 'email', { code: 1 })).toThrow(TemplateError);
    expect(() => svc.render('otp', 'email', { code: 1 })).toThrow(/name/);
    expect(() => svc.render('nope', 'email')).toThrow(TemplateError);
    expect(() => svc.render('promo', 'sms', { name: 'x' })).toThrow(TemplateError);
  });

  it('skips a channel with no address or no template, without calling a sender', async () => {
    const { svc, senders } = setup();
    expect(await svc.send({ userId: 'u2', template: 'otp', channel: 'sms', data: { code: 1 } })).toEqual({
      status: 'failed', attempts: [], skipped: [{ channel: 'sms', reason: 'no_address' }],
    });
    expect(await svc.send({ userId: 'u1', template: 'promo', channel: 'push', data: { name: 'A' } })).toEqual({
      status: 'failed', attempts: [], skipped: [{ channel: 'push', reason: 'no_template' }],
    });
    expect(senders.sms).not.toHaveBeenCalled();
    expect(senders.push).not.toHaveBeenCalled();
  });

  it('reports a sender error as a failed attempt', async () => {
    const { svc, senders } = setup();
    senders.email.mockRejectedValueOnce(new Error('SMTP 421'));
    const r = await svc.send({ userId: 'u1', template: 'promo', channel: 'email', data: { name: 'A' } });
    expect(r.status).toBe('failed');
    expect(r.attempts).toEqual([{ channel: 'email', ok: false, error: 'SMTP 421' }]);
  });

  it('rejects unknown users and templates, and missing data, before sending', async () => {
    const { svc, senders } = setup();
    await expect(svc.send({ userId: 'ghost', template: 'otp', channel: 'sms' })).rejects.toThrow(/unknown user/);
    await expect(svc.send({ userId: 'u1', template: 'nope', channel: 'sms' })).rejects.toThrow(TemplateError);
    await expect(svc.send({ userId: 'u1', template: 'otp', channel: 'sms', data: {} })).rejects.toThrow(TemplateError);
    expect(senders.sms).not.toHaveBeenCalled();
  });
});

describe('L2 · preferences, quiet hours and fallback', () => {
  it('falls back to the next channel when one fails', async () => {
    const { svc, senders, sent } = setup();
    senders.push.mockRejectedValueOnce(new Error('token expired'));
    const r = await svc.send({ userId: 'u1', template: 'otp', channel: ['push', 'sms', 'email'], data: { code: 7, name: 'A' } });
    expect(r.status).toBe('sent');
    expect(r.channel).toBe('sms');
    expect(r.attempts).toEqual([
      { channel: 'push', ok: false, error: 'token expired' },
      { channel: 'sms', ok: true },
    ]);
    expect(sent.map((s) => s[0])).toEqual(['sms']); // email was never tried
  });

  it('skips opted-out channels', async () => {
    const { svc } = setup();
    svc.setPreferences('u1', { optOut: ['sms'] });
    const r = await svc.send({ userId: 'u1', template: 'otp', channel: ['sms', 'email'], data: { code: 7, name: 'A' } });
    expect(r).toMatchObject({ status: 'sent', channel: 'email', skipped: [{ channel: 'sms', reason: 'opted_out' }] });
    expect(() => svc.setPreferences('ghost', {})).toThrow(/unknown user/);
  });

  it('quiet hours block sms and push (not email), including windows that wrap midnight', async () => {
    const { svc, clock } = setup();
    svc.setPreferences('u1', { quietHours: { start: 22, end: 7 } });
    clock.set(Date.UTC(2026, 0, 1, 23));
    const r = await svc.send({ userId: 'u1', template: 'otp', channel: ['push', 'sms', 'email'], data: { code: 1, name: 'A' } });
    expect(r.channel).toBe('email');
    expect(r.skipped).toEqual([
      { channel: 'push', reason: 'quiet_hours' },
      { channel: 'sms', reason: 'quiet_hours' },
    ]);
    clock.set(Date.UTC(2026, 0, 2, 6, 59));
    expect((await svc.send({ userId: 'u1', template: 'otp', channel: 'sms', data: { code: 1 } })).status).toBe('failed');
    clock.set(Date.UTC(2026, 0, 2, 7)); // end hour is exclusive
    expect((await svc.send({ userId: 'u1', template: 'otp', channel: 'sms', data: { code: 1 } })).status).toBe('sent');
  });

  it('critical messages ignore quiet hours but still respect opt-out', async () => {
    const { svc, clock } = setup();
    svc.setPreferences('u1', { quietHours: { start: 0, end: 24 }, optOut: ['push'] });
    clock.set(Date.UTC(2026, 0, 1, 3));
    const r = await svc.send({ userId: 'u1', template: 'otp', channel: ['push', 'sms'], data: { code: 1 }, priority: 'critical' });
    expect(r).toMatchObject({ status: 'sent', channel: 'sms', skipped: [{ channel: 'push', reason: 'opted_out' }] });
  });
});

describe('L3 · dedupe, rate limits, retries and the dead-letter queue', () => {
  it('drops a repeat with the same dedupe key inside the window, including concurrent ones', async () => {
    const { svc, senders, clock } = setup({ dedupeWindowMs: HOUR });
    const req = { userId: 'u1', template: 'otp', channel: 'sms' as const, data: { code: 1 }, dedupeKey: 'order-42-shipped' };
    const [a, b] = await Promise.all([svc.send(req), svc.send(req)]);
    expect([a.status, b.status].sort()).toEqual(['duplicate', 'sent']);
    clock.advance(HOUR - 1);
    expect((await svc.send(req)).status).toBe('duplicate');
    clock.advance(1);
    expect((await svc.send(req)).status).toBe('sent');
    expect(senders.sms).toHaveBeenCalledTimes(2);
  });

  it('a failed send does not burn the dedupe key', async () => {
    const { svc, senders } = setup();
    senders.sms.mockRejectedValueOnce(new Error('down'));
    const req = { userId: 'u1', template: 'otp', channel: 'sms' as const, data: { code: 1 }, dedupeKey: 'k' };
    expect((await svc.send(req)).status).toBe('failed');
    expect((await svc.send(req)).status).toBe('sent');
  });

  it('rate limits each user over a sliding window; critical bypasses it', async () => {
    const { svc, clock } = setup({ rateLimit: { max: 2, windowMs: HOUR } });
    const promo = { userId: 'u1', template: 'promo', channel: 'email' as const, data: { name: 'A' } };
    expect((await svc.send(promo)).status).toBe('sent');
    clock.advance(10 * 60_000);
    expect((await svc.send(promo)).status).toBe('sent');
    expect((await svc.send(promo)).status).toBe('rate_limited');
    expect((await svc.send({ ...promo, userId: 'u2' })).status).toBe('sent'); // per user
    expect((await svc.send({ ...promo, priority: 'critical' })).status).toBe('sent');
    clock.advance(HOUR - 10 * 60_000); // the first send leaves the window
    expect((await svc.send(promo)).status).toBe('sent');
  });

  it('retries a channel with exponential backoff before falling back', async () => {
    const { svc, senders, sleeps } = setup({ maxRetries: 2, baseDelayMs: 100 });
    senders.sms.mockRejectedValue(new Error('gateway timeout'));
    const r = await svc.send({ userId: 'u1', template: 'otp', channel: ['sms', 'email'], data: { code: 1, name: 'A' } });
    expect(r.status).toBe('sent');
    expect(r.channel).toBe('email');
    expect(r.attempts.map((a) => [a.channel, a.ok])).toEqual([
      ['sms', false], ['sms', false], ['sms', false], ['email', true],
    ]);
    expect(sleeps).toEqual([100, 200]);
  });

  it('sends a message to the DLQ only when real attempts failed, and redrives it later', async () => {
    const { svc, senders } = setup({ maxRetries: 1 });
    senders.email.mockRejectedValue(new Error('SES throttled'));
    const req = { userId: 'u1', template: 'promo', channel: 'email' as const, data: { name: 'A' } };
    await svc.send(req);
    await svc.send({ userId: 'u2', template: 'otp', channel: 'sms', data: { code: 1 } }); // skipped only: not a DLQ case
    const dlq = svc.deadLetters();
    expect(dlq).toHaveLength(1);
    expect(dlq[0]).toMatchObject({ request: req, error: 'SES throttled', at: NOON });
    expect(dlq[0]!.attempts).toHaveLength(2);

    senders.email.mockResolvedValue(undefined);
    const results = await svc.redriveDeadLetters();
    expect(results.map((r) => r.status)).toEqual(['sent']);
    expect(svc.deadLetters()).toEqual([]);
  });
});
