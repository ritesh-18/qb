// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Next = () => Promise<void>;
export type Middleware<C> = (ctx: C, next: Next) => unknown | Promise<unknown>;

export function compose<C>(middlewares: Middleware<C>[]): (ctx: C, next?: Next) => Promise<void> {
  throw new Error('TODO');
}

// L2
export function catchErrors<C>(onError: (err: unknown, ctx: C) => unknown): Middleware<C> {
  throw new Error('TODO');
}

// ---------- L3 ----------

export interface Context {
  method: string;
  path: string;
  status: number;
  body: unknown;
  headers: Record<string, string>;
  state: Record<string, unknown>;
}

export interface Request {
  method: string;
  path: string;
}

export function timing(now?: () => number): Middleware<Context> {
  throw new Error('TODO');
}

export class Group {
  route(method: string, path: string, ...handlers: Middleware<Context>[]): this {
    throw new Error('TODO');
  }

  get(path: string, ...handlers: Middleware<Context>[]): this {
    throw new Error('TODO');
  }

  post(path: string, ...handlers: Middleware<Context>[]): this {
    throw new Error('TODO');
  }

  group(prefix: string, ...middlewares: Middleware<Context>[]): Group {
    throw new Error('TODO');
  }
}

export class App {
  use(mw: Middleware<Context>): this {
    throw new Error('TODO');
  }

  route(method: string, path: string, ...handlers: Middleware<Context>[]): this {
    throw new Error('TODO');
  }

  group(prefix: string, ...middlewares: Middleware<Context>[]): Group {
    throw new Error('TODO');
  }

  handle(req: Request): Promise<Context> {
    throw new Error('TODO');
  }
}
