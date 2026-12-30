// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** E maps each event name to its payload type, e.g. { login: { userId: string } }. */
export type EventMap<E> = Record<keyof E, unknown>;
export type Listener<P> = (payload: P) => unknown; // may be async
export type AnyListener<E> = (event: keyof E, payload: E[keyof E]) => unknown; // may be async

export interface EmitterOptions {
  maxListeners?: number; // L3
  onWarning?: (message: string) => void; // L3
  onError?: (error: unknown, event: PropertyKey) => void; // L3
}

export class TypedEmitter<E extends EventMap<E>> {
  constructor(options: EmitterOptions = {}) {
    throw new Error('TODO: implement TypedEmitter');
  }

  on<K extends keyof E>(event: K, listener: Listener<E[K]>): () => void {
    throw new Error('TODO');
  }

  off<K extends keyof E>(event: K, listener: Listener<E[K]>): boolean {
    throw new Error('TODO');
  }

  emit<K extends keyof E>(event: K, payload: E[K]): boolean {
    throw new Error('TODO');
  }

  listenerCount<K extends keyof E>(event: K): number {
    throw new Error('TODO');
  }

  // L2
  once<K extends keyof E>(event: K, listener: Listener<E[K]>): () => void {
    throw new Error('TODO');
  }

  prependListener<K extends keyof E>(event: K, listener: Listener<E[K]>): () => void {
    throw new Error('TODO');
  }

  onAny(listener: AnyListener<E>): () => void {
    throw new Error('TODO');
  }

  // L3
  emitAsync<K extends keyof E>(
    event: K,
    payload: E[K],
    options: { mode?: 'serial' | 'parallel' } = {},
  ): Promise<boolean> {
    throw new Error('TODO');
  }
}
