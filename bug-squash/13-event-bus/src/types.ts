export type Handler<P> = (payload: P) => void | Promise<void>;

export interface Listener {
  id: number;
  handler: Handler<unknown>;
  /** Higher runs first. Equal priorities run in the order they were added. */
  priority: number;
  once: boolean;
}

export interface SubscribeOptions {
  priority?: number;
}

export interface EmitResult {
  /** Handlers that finished without throwing. */
  delivered: number;
  /** Handlers that threw or rejected. */
  failed: number;
}

export interface BusOptions {
  /** Warn when one event has more listeners than this. Default 10. */
  maxListeners?: number;
  /** Called for every handler that throws or rejects. */
  onError?: (error: unknown, event: string) => void;
  /** Called with a human-readable warning, e.g. a likely listener leak. */
  onWarning?: (message: string) => void;
}
