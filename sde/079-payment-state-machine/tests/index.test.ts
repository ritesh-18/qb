import { describe, it, expect, beforeEach } from 'vitest';
import { PaymentProcessor, InvalidTransitionError } from '../src/index';

describe('L1 · authorize, capture, refund', () => {
  let pp: PaymentProcessor;
  beforeEach(() => {
    pp = new PaymentProcessor();
  });

  it('runs the happy path: created → authorized → captured → refunded', () => {
    expect(pp.create('pay_1', 50_000)).toMatchObject({ state: 'created', amount: 50_000 });
    expect(pp.authorize('pay_1')).toMatchObject({ state: 'authorized', authorizedAmount: 50_000 });
    expect(pp.capture('pay_1')).toMatchObject({ state: 'captured', capturedAmount: 50_000 });
    expect(pp.refund('pay_1')).toMatchObject({ state: 'refunded', refundedAmount: 50_000 });
  });

  it('can void an authorization or mark a payment failed', () => {
    pp.create('a', 100);
    pp.authorize('a');
    expect(pp.void('a').state).toBe('voided');
    pp.create('b', 100);
    expect(pp.fail('b').state).toBe('failed');
  });

  it('rejects transitions that skip or go backwards', () => {
    pp.create('p', 100);
    expect(() => pp.capture('p')).toThrow(InvalidTransitionError); // not authorized
    expect(() => pp.refund('p')).toThrow(InvalidTransitionError);
    pp.authorize('p');
    expect(() => pp.authorize('p')).toThrow(InvalidTransitionError);
    pp.capture('p');
    expect(() => pp.void('p')).toThrow(InvalidTransitionError); // too late to void
    expect(() => pp.fail('p')).toThrow(InvalidTransitionError);
    expect(pp.get('p').state).toBe('captured');
  });

  it('validates ids and amounts, and returns copies', () => {
    pp.create('p', 100);
    expect(() => pp.create('p', 100)).toThrow(/exists/);
    expect(() => pp.create('q', 0)).toThrow(RangeError);
    expect(() => pp.create('q', 10.5)).toThrow(RangeError);
    expect(() => pp.get('missing')).toThrow(/unknown/);
    const copy = pp.get('p');
    copy.state = 'captured';
    expect(pp.get('p').state).toBe('created');
  });
});

describe('L2 · partial amounts and idempotent webhooks', () => {
  let pp: PaymentProcessor;
  beforeEach(() => {
    pp = new PaymentProcessor();
    pp.create('p', 10_000);
  });

  it('partial capture, then several partial refunds', () => {
    pp.authorize('p');
    expect(pp.capture('p', 8_000)).toMatchObject({ state: 'captured', capturedAmount: 8_000 });
    expect(pp.refund('p', 3_000)).toMatchObject({ state: 'partially_refunded', refundedAmount: 3_000 });
    expect(() => pp.refund('p', 5_001)).toThrow(RangeError); // only 5,000 left
    expect(pp.refund('p').state).toBe('refunded'); // the rest
    expect(pp.get('p').refundedAmount).toBe(8_000);
  });

  it('rejects captures above the authorization and zero amounts', () => {
    pp.authorize('p');
    expect(() => pp.capture('p', 10_001)).toThrow(RangeError);
    expect(() => pp.capture('p', 0)).toThrow(RangeError);
    pp.capture('p', 1);
    expect(() => pp.capture('p', 1)).toThrow(InvalidTransitionError); // only one capture
  });

  it('applies a webhook once; the same eventId again is a duplicate', () => {
    expect(pp.handleWebhook({ eventId: 'evt_1', type: 'payment.authorized', paymentId: 'p' })).toBe('applied');
    expect(pp.handleWebhook({ eventId: 'evt_1', type: 'payment.authorized', paymentId: 'p' })).toBe('duplicate');
    expect(pp.handleWebhook({ eventId: 'evt_2', type: 'payment.captured', paymentId: 'p', amount: 6_000 })).toBe('applied');
    expect(pp.handleWebhook({ eventId: 'evt_2', type: 'payment.captured', paymentId: 'p', amount: 6_000 })).toBe('duplicate');
    expect(pp.get('p')).toMatchObject({ state: 'captured', capturedAmount: 6_000 });
  });

  it('handles out-of-order events: late ones are ignored, a capture implies authorization', () => {
    expect(pp.handleWebhook({ eventId: 'e2', type: 'payment.captured', paymentId: 'p' })).toBe('applied');
    expect(pp.get('p')).toMatchObject({ state: 'captured', authorizedAmount: 10_000, capturedAmount: 10_000 });
    expect(pp.handleWebhook({ eventId: 'e1', type: 'payment.authorized', paymentId: 'p' })).toBe('ignored');
    expect(pp.handleWebhook({ eventId: 'e3', type: 'payment.failed', paymentId: 'p' })).toBe('ignored');
    expect(pp.get('p').state).toBe('captured');
    expect(pp.handleWebhook({ eventId: 'e4', type: 'payment.authorized', paymentId: 'nope' })).toBe('ignored');
  });

  it('a refund started by us and confirmed by webhook is counted once', () => {
    pp.authorize('p');
    pp.capture('p');
    pp.refund('p', 2_000, 'rf_abc');
    expect(pp.handleWebhook({ eventId: 'e9', type: 'refund.succeeded', paymentId: 'p', amount: 2_000, refundId: 'rf_abc' })).toBe('duplicate');
    expect(pp.get('p').refundedAmount).toBe(2_000);
    // A refund made in the provider's dashboard reaches us only by webhook.
    expect(pp.handleWebhook({ eventId: 'e10', type: 'refund.succeeded', paymentId: 'p', amount: 1_000, refundId: 'rf_dash' })).toBe('applied');
    expect(pp.get('p')).toMatchObject({ refundedAmount: 3_000, state: 'partially_refunded' });
    expect(pp.handleWebhook({ eventId: 'e11', type: 'refund.succeeded', paymentId: 'p', amount: 99_999, refundId: 'rf_x' })).toBe('ignored');
  });
});

describe('L3 · ledger and reconciliation', () => {
  function busy() {
    const pp = new PaymentProcessor();
    pp.create('A', 1_000); pp.authorize('A'); pp.capture('A');
    pp.create('B', 2_000); pp.authorize('B'); pp.capture('B', 1_500);
    pp.refund('B', 500); pp.refund('B', 250);
    pp.create('C', 3_000); pp.authorize('C'); pp.void('C');
    return pp;
  }

  it('writes a ledger entry for every capture and refund, and nothing else', () => {
    const pp = busy();
    expect(pp.ledger()).toEqual([
      { paymentId: 'A', type: 'capture', amount: 1_000 },
      { paymentId: 'B', type: 'capture', amount: 1_500 },
      { paymentId: 'B', type: 'refund', amount: 500, refundId: 'rf_1' },
      { paymentId: 'B', type: 'refund', amount: 250, refundId: 'rf_2' },
    ]);
  });

  it('a matching report reconciles cleanly, even when refunds are summed differently', () => {
    const pp = busy();
    const r = pp.reconcile([
      { paymentId: 'B', type: 'refund', amount: 750 }, // provider reports one total
      { paymentId: 'A', type: 'capture', amount: 1_000 },
      { paymentId: 'B', type: 'capture', amount: 1_500 },
    ]);
    expect(r).toEqual({ matched: 3, discrepancies: [] });
  });

  it('finds missing entries on each side and amount mismatches, sorted', () => {
    const pp = busy();
    const r = pp.reconcile([
      { paymentId: 'B', type: 'capture', amount: 1_400 }, // provider says less
      { paymentId: 'Z', type: 'capture', amount: 999 }, // we never recorded this
      { paymentId: 'B', type: 'refund', amount: 750 },
    ]);
    expect(r.matched).toBe(1);
    expect(r.discrepancies).toEqual([
      { paymentId: 'A', type: 'capture', kind: 'missing_in_report', ledgerAmount: 1_000, reportAmount: 0 },
      { paymentId: 'B', type: 'capture', kind: 'amount_mismatch', ledgerAmount: 1_500, reportAmount: 1_400 },
      { paymentId: 'Z', type: 'capture', kind: 'missing_in_ledger', ledgerAmount: 0, reportAmount: 999 },
    ]);
  });

  it('webhook-driven money movements land in the ledger too, exactly once', () => {
    const pp = new PaymentProcessor();
    pp.create('W', 5_000);
    pp.handleWebhook({ eventId: 'x1', type: 'payment.captured', paymentId: 'W', amount: 4_000 });
    pp.handleWebhook({ eventId: 'x1', type: 'payment.captured', paymentId: 'W', amount: 4_000 });
    pp.handleWebhook({ eventId: 'x2', type: 'refund.succeeded', paymentId: 'W', amount: 1_000, refundId: 'r1' });
    pp.handleWebhook({ eventId: 'x3', type: 'refund.succeeded', paymentId: 'W', amount: 1_000, refundId: 'r1' }); // new event, same refund
    expect(pp.ledger()).toEqual([
      { paymentId: 'W', type: 'capture', amount: 4_000 },
      { paymentId: 'W', type: 'refund', amount: 1_000, refundId: 'r1' },
    ]);
    expect(pp.reconcile([]).discrepancies.map((d) => d.kind)).toEqual(['missing_in_report', 'missing_in_report']);
  });

  it('an empty ledger and an empty report reconcile to nothing', () => {
    expect(new PaymentProcessor().reconcile([])).toEqual({ matched: 0, discrepancies: [] });
  });
});
