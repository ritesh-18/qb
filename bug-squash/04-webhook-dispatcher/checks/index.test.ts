import { describe, it, expect, beforeEach } from 'vitest';
import {
  Dispatcher,
  WebhookReceiver,
  signatureHeader,
  parseSignatureHeader,
  verifySignature,
  classify,
  mulberry32,
  SignatureError,
  SIGNATURE_HEADER,
  type Transport,
} from '../src/index';
import { T0, scriptedTransport, event, endpoint } from '../tests/helpers';

const NOW_SEC = Math.floor(T0 / 1000);
const MINUTE = 60_000;

describe('secret rotation', () => {
  it('a header signed with two secrets keeps both signatures', () => {
    const h = signatureHeader(['new', 'old'], NOW_SEC, '{}');
    expect(parseSignatureHeader(h).signatures).toHaveLength(2);
  });

  it('receivers on the new secret and on the old secret both accept the delivery', async () => {
    let clock = T0;
    const onNew = new WebhookReceiver('whsec_new', () => clock);
    const onOld = new WebhookReceiver('whsec_old', () => clock);
    const fanout: Transport = async (req) => {
      const target = req.url.includes('new') ? onNew : onOld;
      return { status: target.handle({ headers: req.headers, body: req.body }).status };
    };
    const d = new Dispatcher(fanout, { now: () => clock });
    d.addEndpoint(endpoint('shop-new', { secrets: ['whsec_new', 'whsec_old'] }));
    d.addEndpoint(endpoint('shop-old', { secrets: ['whsec_new', 'whsec_old'] }));
    d.publish(event('evt_rot'));
    await d.tick();
    expect(onNew.received).toHaveLength(1);
    expect(onOld.received).toHaveLength(1);
  });
});

describe('retry schedule', () => {
  it('backoff is measured from the failed attempt, not from when the event was created', async () => {
    let clock = T0;
    const { transport } = scriptedTransport([], 503);
    const d = new Dispatcher(transport, { now: () => clock, rng: mulberry32(1) });
    d.addEndpoint(endpoint('shop'));
    const [dl] = d.publish(event('evt_1'));
    clock = T0 + 10 * MINUTE; // the queue was backed up; first attempt happens late
    await d.tick();
    expect(dl!.nextAttemptAt).toBeGreaterThanOrEqual(clock + 15_000);
  });

  it('after a backlog replay, a short outage does not burn through every retry', async () => {
    let clock = T0;
    const HOUR = 60 * MINUTE;
    const outageEnds = T0 + 2 * HOUR + 10 * MINUTE;
    const { transport, requests } = scriptedTransport([]);
    const flaky: Transport = async (req) => (clock < outageEnds ? { status: 503 } : transport(req));
    const d = new Dispatcher(flaky, { now: () => clock, rng: mulberry32(3) });
    d.addEndpoint(endpoint('shop'));
    const [dl] = d.publish(event('evt_1')); // created at T0
    // The dispatcher itself was down for two hours; the backlog is replayed at T0 + 2h.
    for (let s = 0; s <= 30 * 60; s += 10) {
      clock = T0 + 2 * HOUR + s * 1000;
      await d.tick();
    }
    expect(dl!.status).toBe('delivered');
    expect(dl!.attempts).toBeLessThanOrEqual(6);
    expect(requests).toHaveLength(1);
  });
});

describe('extra edge cases for the visible-test fixes', () => {
  it('rejects a timestamp too far in the future as well as the past', () => {
    const body = '{}';
    expect(() => verifySignature(signatureHeader(['s'], NOW_SEC + 301, body), 's', body, NOW_SEC)).toThrow(SignatureError);
    expect(() => verifySignature(signatureHeader(['s'], NOW_SEC - 300, body), 's', body, NOW_SEC)).not.toThrow();
  });

  it('classifies statuses', () => {
    expect([200, 204].map(classify)).toEqual(['delivered', 'delivered']);
    expect([0, 500, 502, 408, 429].map(classify)).toEqual(['retry', 'retry', 'retry', 'retry', 'retry']);
    expect([400, 401, 404, 410, 422].map(classify)).toEqual(['fail', 'fail', 'fail', 'fail', 'fail']);
  });

  it('maxAttempts 1 means exactly one try', async () => {
    let clock = T0;
    const { transport, requests } = scriptedTransport([], 500);
    const d = new Dispatcher(transport, { now: () => clock, maxAttempts: 1 });
    d.addEndpoint(endpoint('shop'));
    d.publish(event('evt_1'));
    await d.tick();
    clock += 3_600_000;
    await d.tick();
    expect(requests).toHaveLength(1);
  });

  it('a body with escaped unicode verifies as-is', () => {
    const receiver = new WebhookReceiver('k', () => T0);
    const raw = '{"id":"evt_u","type":"x","createdAt":0,"data":{"note":"\\u20b9100"}}';
    const res = receiver.handle({ headers: { [SIGNATURE_HEADER]: signatureHeader(['k'], NOW_SEC, raw) }, body: raw });
    expect(res.status).toBe(200);
  });
});
