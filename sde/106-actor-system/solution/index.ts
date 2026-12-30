export type SupervisorStrategy = 'restart' | 'stop' | 'escalate';

export interface SupervisorOptions {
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
  spawn<S2, M2>(name: string, props: ActorProps<S2, M2>): ActorRef<M2>;
}

export interface ActorProps<S, M> {
  initialState: () => S;
  receive: (state: S, message: M, ctx: ActorContext<M>) => S | Promise<S>;
  supervisor?: SupervisorOptions;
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
  now?: () => number;
  askTimeoutMs?: number;
  onLifecycle?: (event: LifecycleEvent) => void;
}

export class AskTimeoutError extends Error {
  override name = 'AskTimeoutError';
  constructor(actor: string, ms: number) {
    super(`ask to "${actor}" timed out after ${ms}ms`);
  }
}

export class ActorStoppedError extends Error {
  override name = 'ActorStoppedError';
  constructor(actor: string) {
    super(`actor "${actor}" is stopped`);
  }
}

// The parts of the system a Cell needs. Kept as a plain object so they stay off the public API.
interface Internals {
  now: () => number;
  emit: (e: LifecycleEvent) => void;
  deadLetter: (actor: string, message: unknown) => void;
  busy: (delta: number) => void;
  spawn: <S, M>(name: string, props: ActorProps<S, M>, parent?: Cell<any, any>) => Cell<S, M>;
  stop: (cell: Cell<any, any>) => void;
}

class Cell<S, M> implements ActorRef<M> {
  alive = true;
  readonly children = new Set<Cell<any, any>>();
  readonly mailbox: M[] = [];
  private readonly failures: unknown[] = []; // escalated by children; handled before user messages
  private state: S;
  private running = false;
  private restartTimes: number[] = [];
  private readonly ctx: ActorContext<M>;

  constructor(
    readonly name: string,
    private readonly props: ActorProps<S, M>,
    private readonly sys: Internals,
    readonly parent: Cell<any, any> | undefined,
  ) {
    this.state = props.initialState();
    this.ctx = { self: this, spawn: (n, p) => sys.spawn(n, p, this) };
  }

  get isAlive(): boolean {
    return this.alive;
  }

  tell(message: M): void {
    if (!this.alive) return this.sys.deadLetter(this.name, message);
    this.mailbox.push(message);
    this.schedule();
  }

  childFailed(error: unknown): void {
    if (!this.alive) return;
    this.failures.push(error);
    this.schedule();
  }

  private schedule(): void {
    if (this.running) return; // the running drain loop will pick the message up
    this.running = true;
    this.sys.busy(+1);
    queueMicrotask(() => void this.drain()); // tell() never runs receive synchronously
  }

  // Exactly one drain loop per actor, so messages are processed one at a time, in order.
  private async drain(): Promise<void> {
    try {
      while (this.alive) {
        if (this.failures.length > 0) {
          this.handleFailure(this.failures.shift());
          continue;
        }
        if (this.mailbox.length === 0) break;
        const message = this.mailbox.shift() as M;
        try {
          const next = await this.props.receive(this.state, message, this.ctx);
          if (this.alive) this.state = next;
        } catch (err) {
          if (this.alive) this.handleFailure(err);
        }
      }
    } finally {
      this.running = false;
      this.sys.busy(-1);
    }
  }

  private handleFailure(error: unknown): void {
    const sup = { strategy: 'restart' as SupervisorStrategy, maxRestarts: 3, withinMs: 60_000, ...this.props.supervisor };
    if (sup.strategy === 'restart') {
      const now = this.sys.now();
      this.restartTimes = this.restartTimes.filter((t) => now - t < sup.withinMs);
      if (this.restartTimes.length >= sup.maxRestarts) return this.sys.stop(this); // restart budget used up
      this.restartTimes.push(now);
      this.state = this.props.initialState(); // fresh state; the failing message is dropped
      this.sys.emit({ actor: this.name, type: 'restarted', error });
    } else if (sup.strategy === 'stop') {
      this.sys.stop(this);
    } else {
      this.sys.emit({ actor: this.name, type: 'escalated', error });
      this.sys.stop(this);
      this.parent?.childFailed(error);
    }
  }
}

export class ActorSystem {
  readonly deadLetters: DeadLetter[] = [];
  private readonly cells = new Map<string, Cell<any, any>>();
  private readonly askTimeoutMs: number;
  private readonly internals: Internals;
  private busyCount = 0;
  private idleWaiters: Array<() => void> = [];

  constructor(options: ActorSystemOptions = {}) {
    this.askTimeoutMs = options.askTimeoutMs ?? 1000;
    const onLifecycle = options.onLifecycle;
    this.internals = {
      now: options.now ?? Date.now,
      emit: (e) => onLifecycle?.(e),
      deadLetter: (actor, message) => this.deadLetters.push({ actor, message }),
      busy: (delta) => {
        this.busyCount += delta;
        if (this.busyCount === 0) for (const w of this.idleWaiters.splice(0)) w();
      },
      spawn: (name, props, parent) => this.spawnCell(name, props, parent),
      stop: (cell) => this.stopCell(cell),
    };
  }

  spawn<S, M>(name: string, props: ActorProps<S, M>): ActorRef<M> {
    return this.spawnCell(name, props, undefined);
  }

  ask<M, R>(ref: ActorRef<M>, build: (reply: (value: R) => void) => M, timeoutMs = this.askTimeoutMs): Promise<R> {
    if (!ref.isAlive) return Promise.reject(new ActorStoppedError(ref.name));
    return new Promise<R>((resolve, reject) => {
      let settled = false;
      const message = build((value) => {
        if (settled) return; // late replies are ignored
        settled = true;
        clearTimeout(timer);
        resolve(value);
      });
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new AskTimeoutError(ref.name, timeoutMs));
      }, timeoutMs);
      ref.tell(message);
    });
  }

  stop<M>(ref: ActorRef<M>): void {
    const cell = this.cells.get(ref.name);
    if (cell && cell === (ref as unknown)) this.stopCell(cell);
  }

  /** Resolves once every mailbox is empty and no actor is processing a message. */
  idle(): Promise<void> {
    if (this.busyCount === 0) return Promise.resolve();
    return new Promise((resolve) => this.idleWaiters.push(resolve));
  }

  private spawnCell<S, M>(name: string, props: ActorProps<S, M>, parent: Cell<any, any> | undefined): Cell<S, M> {
    if (this.cells.has(name)) throw new Error(`actor name "${name}" is already taken`);
    const cell = new Cell(name, props, this.internals, parent);
    this.cells.set(name, cell);
    parent?.children.add(cell);
    return cell;
  }

  private stopCell(cell: Cell<any, any>): void {
    if (!cell.alive) return;
    cell.alive = false;
    for (const child of cell.children) this.stopCell(child); // children never outlive their parent
    for (const m of cell.mailbox.splice(0)) this.deadLetters.push({ actor: cell.name, message: m });
    this.cells.delete(cell.name);
    cell.parent?.children.delete(cell);
    this.internals.emit({ actor: cell.name, type: 'stopped' });
  }
}
