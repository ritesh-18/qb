import { describe, expect, it } from 'vitest';
import { InvalidTransitionError, OrderError } from '../src/index';
import { CHAI, KETTLE, setup } from './helpers';

describe('order lifecycle', () => {
  it('computes the total from price and quantity', async () => {
    const { service } = setup();
    const order = await service.create('cust-1', [{ ...CHAI, qty: 2 }, KETTLE]);
    expect(order.totalPaise).toBe(24900 * 2 + 89900);
  });

  it('goes from created to delivered and records history', async () => {
    const { service } = setup();
    const { id } = await service.create('cust-1', [CHAI]);
    await service.pay(id, { id: 'pay_1', amountPaise: 24900 });
    await service.ship(id);
    const order = await service.deliver(id);
    expect(order.status).toBe('delivered');
    expect(order.history.map((h) => `${h.from}->${h.to}`)).toEqual(['created->paid', 'paid->shipped', 'shipped->delivered']);
  });

  it('rejects a payment that does not match the total', async () => {
    const { service } = setup();
    const { id } = await service.create('cust-1', [CHAI]);
    await expect(service.pay(id, { id: 'pay_1', amountPaise: 2490 })).rejects.toBeInstanceOf(OrderError);
  });

  it('cannot ship an unpaid order', async () => {
    const { service } = setup();
    const { id } = await service.create('cust-1', [CHAI]);
    await expect(service.ship(id)).rejects.toBeInstanceOf(InvalidTransitionError);
  });

  it('can cancel a paid order before shipping', async () => {
    const { service } = setup();
    const { id } = await service.create('cust-1', [CHAI]);
    await service.pay(id, { id: 'pay_1', amountPaise: 24900 });
    expect((await service.cancel(id)).status).toBe('cancelled');
  });

  it('cannot cancel an order that was already delivered', async () => {
    const { service } = setup();
    const { id } = await service.create('cust-1', [CHAI]);
    await service.pay(id, { id: 'pay_1', amountPaise: 24900 });
    await service.ship(id);
    await service.deliver(id);
    await expect(service.cancel(id)).rejects.toBeInstanceOf(InvalidTransitionError);
    expect((await service.get(id)).status).toBe('delivered');
  });
});

describe('refunds', () => {
  it('allows partial refunds and moves to refunded when fully refunded', async () => {
    const { service } = setup();
    const { id } = await service.create('cust-1', [KETTLE]);
    await service.pay(id, { id: 'pay_1', amountPaise: 89900 });
    await service.ship(id);
    await service.deliver(id);
    expect((await service.refund(id, 40000)).status).toBe('delivered');
    const order = await service.refund(id, 49900);
    expect(order).toMatchObject({ status: 'refunded', refundedPaise: 89900 });
  });

  it('cannot refund more than was paid', async () => {
    const { service } = setup();
    const { id } = await service.create('cust-1', [KETTLE]);
    await service.pay(id, { id: 'pay_1', amountPaise: 89900 });
    await service.refund(id, 60000);
    await expect(service.refund(id, 60000)).rejects.toThrow(/exceeds refundable amount 29900/);
  });

  it('rejects a zero or fractional refund', async () => {
    const { service } = setup();
    const { id } = await service.create('cust-1', [KETTLE]);
    await service.pay(id, { id: 'pay_1', amountPaise: 89900 });
    await expect(service.refund(id, 0)).rejects.toBeInstanceOf(OrderError);
    await expect(service.refund(id, 10.5)).rejects.toBeInstanceOf(OrderError);
  });
});

describe('events', () => {
  it('emits one event per change, in order', async () => {
    const { service, events } = setup();
    const { id } = await service.create('cust-1', [CHAI]);
    await service.pay(id, { id: 'pay_1', amountPaise: 24900 });
    await service.cancel(id);
    expect(events.map((e) => e.type)).toEqual(['order.created', 'order.paid', 'order.cancelled']);
  });

  it('listeners that read the order see the new status', async () => {
    const { service, bus } = setup();
    const seen: string[] = [];
    bus.on('order.paid', async (e) => {
      seen.push((await service.get(e.orderId)).status); // e.g. the invoice mailer loads the order
    });
    const { id } = await service.create('cust-1', [CHAI]);
    await service.pay(id, { id: 'pay_1', amountPaise: 24900 });
    expect(seen).toEqual(['paid']);
  });
});

describe('webhooks', () => {
  it('a payment webhook pays the order', async () => {
    const { service } = setup();
    const { id } = await service.create('cust-1', [CHAI]);
    const result = await service.handleWebhook({ id: 'wh_1', type: 'payment.captured', orderId: id, paymentId: 'pay_1', amountPaise: 24900 });
    expect(result).toBe('processed');
    expect((await service.get(id)).status).toBe('paid');
  });

  it('ignores a webhook that is delivered again later', async () => {
    const { service } = setup();
    const { id } = await service.create('cust-1', [CHAI]);
    const hook = { id: 'wh_1', type: 'payment.captured', orderId: id, paymentId: 'pay_1', amountPaise: 24900 } as const;
    await service.handleWebhook(hook);
    expect(await service.handleWebhook(hook)).toBe('duplicate');
  });

  it('processes a webhook once when the provider sends it twice at the same moment', async () => {
    const { service, events } = setup();
    const { id } = await service.create('cust-1', [CHAI]);
    const hook = { id: 'wh_1', type: 'payment.captured', orderId: id, paymentId: 'pay_1', amountPaise: 24900 } as const;
    const results = await Promise.all([service.handleWebhook(hook), service.handleWebhook(hook)]);
    expect(results.sort()).toEqual(['duplicate', 'processed']);
    expect(events.filter((e) => e.type === 'order.paid')).toHaveLength(1);
    expect((await service.get(id)).history).toHaveLength(1);
  });

  it('a webhook that failed can succeed when the provider retries it', async () => {
    const { service } = setup();
    const { id } = await service.create('cust-1', [CHAI]);
    await service.pay(id, { id: 'pay_1', amountPaise: 24900 });
    const hook = { id: 'wh_9', type: 'shipment.delivered', orderId: id } as const;
    await expect(service.handleWebhook(hook)).rejects.toBeInstanceOf(InvalidTransitionError);
    await service.ship(id);
    expect(await service.handleWebhook(hook)).toBe('processed');
  });
});
