import { describe, it, expect, beforeEach } from 'vitest';
import {
  Dispatcher,
  WebhookReceiver,
  SignatureError,
  computeSignature,
  signatureHeader,
  verifySignature,
  mulberry32,
  SIGNATURE_HEADER,
  type Transport,
} from '../src/index';
import { T0, scriptedTransport, event, endpoint } from './helpers';

const NOW_SEC = Math.floor(T0 / 1000);
const BODY = '{"id":"evt_1","type":"payment.captured"}';

describe('signing', () => {
  it('builds a header with a timestamp and one signature per secret', () => {
    const h = signatureHeader(['s1'], NOW_SEC, BODY);
    expect(h).toBe(`t=${NOW_SEC},v1=${computeSignature('s1', NOW_SEC, BODY)}`);
    expect(computeSignature('s1', NOW_SEC, BODY)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('accepts a fresh, correct signature', () => {
    const h = signatureHeader(['s1'], NOW_SEC - 10, BODY);
    expect(() => verifySignature(h, 's1', BODY, NOW_SEC)).not.toThrow();
  });

  it('rejects a changed body or the wrong secret', () => {
    const h = signatureHeader(['s1'], NOW_SEC, BODY);
    expect(() => verifySignature(h, 's1', BODY.replace('evt_1', 'evt_2'), NOW_SEC)).toThrow(SignatureError);
    expect(() => verifySignature(h, 's2', BODY, NOW_SEC)).toThrow(SignatureError);
  });

  it('rejects a replay of an old request', () => {
    const h = signatureHeader(['s1'], NOW_SEC - 301, BODY);
    expect(() => verifySignature(h, 's1', BODY, NOW_SEC)).toThrow(/tolerance/);
  });

  it('rejects a malformed header', () => {
    expect(() => verifySignature('garbage', 's1', BODY, NOW_SEC)).toThrow(SignatureError);
    expect(() => verifySignature(`t=${NOW_SEC}`, 's1', BODY, NOW_SEC)).toThrow(SignatureError);
  });
});

describe('delivery', () => {
  let clock: number;

  beforeEach(() => {
    clock = T0;
  });

  it('sends each event to the endpoints subscribed to its type, signed', async () => {
    const { transport, requests } = scriptedTransport([]);
    const d = new Dispatcher(transport, { now: () => clock });
    d.addEndpoint(endpoint('zomato', { events: ['payment.captured'] }));
    d.addEndpoint(endpoint('swiggy', { events: ['refund.created'] }));
    d.addEndpoint(endpoint('paused', { enabled: false }));
    d.publish(event('evt_1'));
    expect(await d.tick()).toBe(1);
    expect(requests).toHaveLength(1);
    expect(requests[0]!.url).toBe('https://zomato.example.in/webhooks');
    const sig = requests[0]!.headers[SIGNATURE_HEADER]!;
    expect(() => verifySignature(sig, 'whsec_test_1', requests[0]!.body, NOW_SEC)).not.toThrow();
  });

  it('retries a 503 after a backoff and then succeeds', async () => {
    const { transport, requests } = scriptedTransport([503, 200]);
    const d = new Dispatcher(transport, { now: () => clock, rng: mulberry32(7) });
    d.addEndpoint(endpoint('zomato'));
    const [dl] = d.publish(event('evt_1'));
    await d.tick();
    expect(dl!.status).toBe('pending');
    expect(dl!.nextAttemptAt).toBeGreaterThanOrEqual(T0 + 15_000);
    clock = dl!.nextAttemptAt - 1;
    expect(await d.tick()).toBe(0);
    clock = dl!.nextAttemptAt;
    await d.tick();
    expect(dl!.status).toBe('delivered');
    expect(requests).toHaveLength(2);
  });

  it('stops after maxAttempts attempts in total', async () => {
    const { transport, requests } = scriptedTransport([], 500);
    const d = new Dispatcher(transport, { now: () => clock, maxAttempts: 3 });
    d.addEndpoint(endpoint('zomato'));
    const [dl] = d.publish(event('evt_1'));
    for (let i = 0; i < 10; i++) {
      await d.tick();
      clock += 3_600_000;
    }
    expect(requests).toHaveLength(3);
    expect(dl!.status).toBe('dead');
    expect(d.deadLetters()).toHaveLength(1);
  });

  it('does not retry a request the endpoint rejected as invalid', async () => {
    const { transport, requests } = scriptedTransport([410]);
    const d = new Dispatcher(transport, { now: () => clock });
    d.addEndpoint(endpoint('old-shop'));
    const [dl] = d.publish(event('evt_1'));
    for (let i = 0; i < 5; i++) {
      await d.tick();
      clock += 3_600_000;
    }
    expect(requests).toHaveLength(1);
    expect(dl!.status).toBe('dead');
    expect(dl!.lastStatus).toBe(410);
  });

  it('retries on 429 and on network errors', async () => {
    const { transport, requests } = scriptedTransport([429, 'network', 200]);
    const d = new Dispatcher(transport, { now: () => clock });
    d.addEndpoint(endpoint('zomato'));
    const [dl] = d.publish(event('evt_1'));
    for (let i = 0; i < 3; i++) {
      await d.tick();
      clock += 3_600_000;
    }
    expect(requests).toHaveLength(3);
    expect(dl!.status).toBe('delivered');
  });
});

describe('receiver', () => {
  let clock: number;

  beforeEach(() => {
    clock = T0;
  });

  function wire(receiver: WebhookReceiver): Transport {
    return async (req) => ({ status: receiver.handle({ headers: req.headers, body: req.body }).status });
  }

  it('accepts a delivery from our dispatcher and ignores a duplicate', async () => {
    const receiver = new WebhookReceiver('whsec_test_1', () => clock);
    const d = new Dispatcher(wire(receiver), { now: () => clock });
    d.addEndpoint(endpoint('shop'));
    d.publish(event('evt_1', { amount: 49900, currency: 'INR' }));
    d.publish(event('evt_1', { amount: 49900, currency: 'INR' }));
    await d.tick();
    expect(receiver.received.map((e) => e.id)).toEqual(['evt_1']);
  });

  it('accepts events that contain ₹ and Hindi text', async () => {
    const receiver = new WebhookReceiver('whsec_test_1', () => clock);
    const d = new Dispatcher(wire(receiver), { now: () => clock });
    d.addEndpoint(endpoint('shop'));
    const [dl] = d.publish(event('evt_2', { description: '₹499 का ऑर्डर', city: 'पुणे' }));
    await d.tick();
    expect(dl!.lastStatus).toBe(200);
    expect(receiver.received[0]!.data.city).toBe('पुणे');
  });

  it('verifies the body exactly as it was received', () => {
    const receiver = new WebhookReceiver('whsec_test_1', () => clock);
    const raw = '{"id": "evt_3", "type": "payment.captured", "data": {"amount": 100}}';
    const res = receiver.handle({ headers: { [SIGNATURE_HEADER]: signatureHeader(['whsec_test_1'], NOW_SEC, raw) }, body: raw });
    expect(res.status).toBe(200);
  });

  it('rejects a request with no signature or a bad one', () => {
    const receiver = new WebhookReceiver('whsec_test_1', () => clock);
    expect(receiver.handle({ headers: {}, body: BODY }).status).toBe(400);
    const bad = signatureHeader(['someone-else'], NOW_SEC, BODY);
    expect(receiver.handle({ headers: { [SIGNATURE_HEADER]: bad }, body: BODY }).status).toBe(401);
  });
});
