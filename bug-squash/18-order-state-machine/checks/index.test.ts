import { describe, expect, it, vi } from 'vitest';
import { InvalidTransitionError, OrderError } from '../src/index';
import { CHAI, KETTLE, setup } from '../tests/helpers';

describe('checks: refunds only return money that was paid', () => {
  it('rejects a refund on a cancelled order that was never paid', async () => {
    const { service } = setup();
    const { id } = await service.create('cust-1', [{ ...CHAI, pricePaise: 49900 }]);
    await service.cancel(id);
    await expect(service.refund(id, 49900)).rejects.toBeInstanceOf(OrderError);
    expect((await service.get(id)).refundedPaise).toBe(0);
  });

  it('rejects a partial refund on an unpaid order', async () => {
    const { service } = setup();
    const { id } = await service.create('cust-1', [KETTLE]);
    await expect(service.refund(id, 100)).rejects.toThrow(/exceeds refundable amount 0/);
  });
});

describe('checks: a failing listener does not fail the operation', () => {
  it('pay succeeds and other listeners still run when the SMS listener throws', async () => {
    const { service, bus } = setup();
    const invoice = vi.fn();
    bus.on('order.paid', () => {
      throw new Error('SMS gateway 503');
    });
    bus.on('order.paid', invoice);
    const { id } = await service.create('cust-1', [CHAI]);
    const order = await service.pay(id, { id: 'pay_1', amountPaise: 24900 });
    expect(order.status).toBe('paid');
    expect(invoice).toHaveBeenCalledTimes(1);
    expect(bus.failures).toEqual([{ type: 'order.paid', error: 'SMS gateway 503' }]);
  });

  it('a webhook whose listener fails is not retried into a second payment', async () => {
    const { service, bus } = setup();
    bus.on('order.paid', async () => {
      throw new Error('search indexer down');
    });
    const { id } = await service.create('cust-1', [CHAI]);
    const hook = { id: 'wh_1', type: 'payment.captured', orderId: id, paymentId: 'pay_1', amountPaise: 24900 } as const;
    expect(await service.handleWebhook(hook)).toBe('processed');
    expect(await service.handleWebhook(hook)).toBe('duplicate');
  });
});

describe('checks: edge cases for the visible fixes', () => {
  it('a delivered order cannot move to cancelled even through a refund first', async () => {
    const { service } = setup();
    const { id } = await service.create('cust-1', [CHAI]);
    await service.pay(id, { id: 'pay_1', amountPaise: 24900 });
    await service.ship(id);
    await service.deliver(id);
    await service.refund(id, 100);
    await expect(service.cancel(id)).rejects.toBeInstanceOf(InvalidTransitionError);
  });

  it('three simultaneous deliveries of one webhook apply once', async () => {
    const { service, events } = setup();
    const { id } = await service.create('cust-1', [CHAI]);
    const hook = { id: 'wh_7', type: 'payment.captured', orderId: id, paymentId: 'pay_7', amountPaise: 24900 } as const;
    await Promise.all([service.handleWebhook(hook), service.handleWebhook(hook), service.handleWebhook(hook)]);
    expect(events.filter((e) => e.type === 'order.paid')).toHaveLength(1);
  });

  it('a shipped listener sees the shipped status', async () => {
    const { service, bus } = setup();
    let status = '';
    bus.on('order.shipped', async (e) => {
      status = (await service.get(e.orderId)).status;
    });
    const { id } = await service.create('cust-1', [CHAI]);
    await service.pay(id, { id: 'pay_1', amountPaise: 24900 });
    await service.ship(id);
    expect(status).toBe('shipped');
  });

  it('quantity counts in the total for a payment', async () => {
    const { service } = setup();
    const { id } = await service.create('cust-1', [{ ...CHAI, qty: 3 }]);
    await expect(service.pay(id, { id: 'pay_1', amountPaise: 24900 * 3 })).resolves.toMatchObject({ status: 'paid' });
  });
});
