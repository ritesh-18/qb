import { EventBus, OrderService, OrderStore, type LineItem, type OrderEvent } from '../src/index';

export const CHAI: LineItem = { sku: 'MASALA-CHAI-250G', pricePaise: 24900, qty: 1 };
export const KETTLE: LineItem = { sku: 'STEEL-KETTLE', pricePaise: 89900, qty: 1 };

export function setup() {
  const store = new OrderStore();
  const bus = new EventBus();
  const events: OrderEvent[] = [];
  bus.on('*', (e) => {
    events.push(e);
  });
  let clock = Date.UTC(2026, 9, 20, 4, 30); // 10:00 IST
  const service = new OrderService(store, bus, () => (clock += 1000));
  return { store, bus, events, service };
}
