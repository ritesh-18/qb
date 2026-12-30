import type { Handler, Listener } from './types';

/** Keeps listeners per event name, sorted by priority (highest first). */
export class ListenerRegistry {
  private readonly byEvent = new Map<string, Listener[]>();
  private nextId = 1;

  add(event: string, handler: Handler<unknown>, priority: number, once: boolean): Listener {
    const listener: Listener = { id: this.nextId++, handler, priority, once };
    const list = this.byEvent.get(event) ?? [];
    // Insert before the first listener with a lower priority, so that
    // equal priorities keep their registration order.
    let index = list.findIndex((l) => l.priority < priority);
    if (index === -1) index = list.length;
    list.splice(index, 0, listener);
    this.byEvent.set(event, list);
    return listener;
  }

  remove(event: string, id: number): boolean {
    const list = this.byEvent.get(event);
    if (!list) return false;
    const index = list.findIndex((l) => l.id === id);
    if (index === -1) return false;
    list.splice(index, 1);
    if (list.length === 0) this.byEvent.delete(event);
    return true;
  }

  findByHandler(event: string, handler: Handler<unknown>): Listener | undefined {
    return this.byEvent.get(event)?.find((l) => l.handler === handler);
  }

  /** The listeners for an event, in the order they should run. */
  list(event: string): Listener[] {
    return [...(this.byEvent.get(event) ?? [])];
  }

  count(event: string): number {
    return this.byEvent.get(event)?.length ?? 0;
  }

  events(): string[] {
    return [...this.byEvent.keys()];
  }

  clear(event?: string): void {
    if (event === undefined) this.byEvent.clear();
    else this.byEvent.delete(event);
  }
}
