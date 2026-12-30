import type { BusOptions, EmitResult, Handler, SubscribeOptions } from './types';
import { ListenerRegistry } from './listeners';
import { TimeoutError } from './errors';

type EventMap = Record<string, unknown>;

/**
 * In-process event bus. `emit` runs handlers one after another, in priority
 * order, awaiting each. A failing handler does not stop the others.
 */
export class EventBus<E extends EventMap> {
  private readonly registry = new ListenerRegistry();
  private readonly maxListeners: number;

  constructor(private readonly options: BusOptions = {}) {
    this.maxListeners = options.maxListeners ?? 10;
  }

  /** Subscribes and returns a function that unsubscribes. */
  on<K extends keyof E & string>(event: K, handler: Handler<E[K]>, opts: SubscribeOptions = {}): () => void {
    return this.subscribe(event, handler, opts, false);
  }

  /** Like `on`, but the handler runs at most once. */
  once<K extends keyof E & string>(event: K, handler: Handler<E[K]>, opts: SubscribeOptions = {}): () => void {
    return this.subscribe(event, handler, opts, true);
  }

  off<K extends keyof E & string>(event: K, handler: Handler<E[K]>): boolean {
    const listener = this.registry.findByHandler(event, handler as Handler<unknown>);
    return listener ? this.registry.remove(event, listener.id) : false;
  }

  async emit<K extends keyof E & string>(event: K, payload: E[K]): Promise<EmitResult> {
    const result: EmitResult = { delivered: 0, failed: 0 };
    for (const listener of this.registry.list(event)) {
      if (listener.once) this.registry.remove(event, listener.id);
      try {
        await listener.handler(payload);
        result.delivered++;
      } catch (error) {
        result.failed++;
        this.options.onError?.(error, event);
      }
    }
    return result;
  }

  /** Resolves with the next payload of `event`, or rejects with TimeoutError. */
  waitFor<K extends keyof E & string>(event: K, timeoutMs: number): Promise<E[K]> {
    return new Promise<E[K]>((resolve, reject) => {
      const unsubscribe = this.once(event, (payload) => {
        clearTimeout(timer);
        resolve(payload);
      });
      const timer = setTimeout(() => {
        unsubscribe();
        reject(new TimeoutError(event, timeoutMs));
      }, timeoutMs);
    });
  }

  listenerCount(event: keyof E & string): number {
    return this.registry.count(event);
  }

  /** Events that currently have at least one listener. */
  eventNames(): string[] {
    return this.registry.events();
  }

  removeAllListeners(event?: keyof E & string): void {
    this.registry.clear(event);
  }

  private subscribe(event: string, handler: Handler<never>, opts: SubscribeOptions, once: boolean): () => void {
    const listener = this.registry.add(event, handler as Handler<unknown>, opts.priority ?? 0, once);
    const count = this.registry.count(event);
    if (count > this.maxListeners) {
      this.options.onWarning?.(
        `Possible listener leak: ${count} listeners for "${event}" (max ${this.maxListeners})`,
      );
    }
    return () => {
      this.registry.remove(event, listener.id);
    };
  }
}
