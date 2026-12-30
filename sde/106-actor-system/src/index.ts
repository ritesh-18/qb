// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type SupervisorStrategy = 'restart' | 'stop' | 'escalate'; // L3

export interface SupervisorOptions {
  // L3
  strategy: SupervisorStrategy;
  maxRestarts?: number; // default 3
  withinMs?: number; // default 60_000
}

export interface ActorRef<M> {
  readonly name: string;
  readonly isAlive: boolean;
  tell(message: M): void;
}

export interface ActorContext<M> {
  readonly self: ActorRef<M>;
  spawn<S2, M2>(name: string, props: ActorProps<S2, M2>): ActorRef<M2>; // L3: child actors
}

export interface ActorProps<S, M> {
  initialState: () => S;
  receive: (state: S, message: M, ctx: ActorContext<M>) => S | Promise<S>;
  supervisor?: SupervisorOptions; // L3
}

export interface LifecycleEvent {
  actor: string;
  type: 'restarted' | 'stopped' | 'escalated';
  error?: unknown;
}

export interface DeadLetter {
  actor: string;
  message: unknown;
}

export interface ActorSystemOptions {
  now?: () => number; // L3
  askTimeoutMs?: number; // L2, default 1000
  onLifecycle?: (event: LifecycleEvent) => void; // L3
}

// L2
export class AskTimeoutError extends Error {
  override name = 'AskTimeoutError';
  constructor(actor: string, ms: number) {
    super(`ask to "${actor}" timed out after ${ms}ms`);
  }
}

// L2
export class ActorStoppedError extends Error {
  override name = 'ActorStoppedError';
  constructor(actor: string) {
    super(`actor "${actor}" is stopped`);
  }
}

export class ActorSystem {
  readonly deadLetters: DeadLetter[] = []; // L2

  constructor(options: ActorSystemOptions = {}) {
    throw new Error('TODO: implement ActorSystem');
  }

  spawn<S, M>(name: string, props: ActorProps<S, M>): ActorRef<M> {
    throw new Error('TODO');
  }

  /** Resolves once every mailbox is empty and no actor is processing a message. */
  idle(): Promise<void> {
    throw new Error('TODO');
  }

  // L2
  ask<M, R>(ref: ActorRef<M>, build: (reply: (value: R) => void) => M, timeoutMs?: number): Promise<R> {
    throw new Error('TODO');
  }

  // L2
  stop<M>(ref: ActorRef<M>): void {
    throw new Error('TODO');
  }
}
