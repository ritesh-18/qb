import type { OrderStatus } from './states';

export interface OrderEvent {
  type: string;
  orderId: string;
  status: OrderStatus;
  at: number;
}

export type Listener = (event: OrderEvent) => void | Promise<void>;

/**
 * In-process event bus. Listeners send SMS, update search, notify the warehouse.
 * A failing listener must never fail the order operation that emitted the event.
 */
export class EventBus {
  private readonly listeners = new Map<string, Listener[]>();
  readonly failures: Array<{ type: string; error: string }> = [];

  on(type: string, listener: Listener): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  async emit(event: OrderEvent): Promise<void> {
    const targets = [...(this.listeners.get(event.type) ?? []), ...(this.listeners.get('*') ?? [])];
    for (const listener of targets) {
      try {
        await listener(event);
      } catch (err) {
        this.failures.push({ type: event.type, error: err instanceof Error ? err.message : String(err) });
      }
    }
  }
}
