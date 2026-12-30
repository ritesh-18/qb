export type Next = () => Promise<void>;
export type Middleware<C> = (ctx: C, next: Next) => unknown | Promise<unknown>;

/**
 * Koa-style onion: each middleware gets a next() that runs the rest of the chain
 * and resolves when everything downstream has finished.
 */
export function compose<C>(middlewares: Middleware<C>[]): (ctx: C, next?: Next) => Promise<void> {
  if (!Array.isArray(middlewares)) throw new TypeError('middlewares must be an array');
  for (const mw of middlewares) if (typeof mw !== 'function') throw new TypeError('middleware must be a function');

  return function run(ctx: C, finalNext?: Next): Promise<void> {
    let lastCalled = -1;
    const dispatch = async (i: number): Promise<void> => {
      if (i <= lastCalled) throw new Error('next() called multiple times');
      lastCalled = i;
      const fn = i === middlewares.length ? finalNext : middlewares[i];
      if (!fn) return;
      // async wrapper turns a synchronous throw into a rejected promise
      await fn(ctx, () => dispatch(i + 1));
    };
    return dispatch(0);
  };
}

/** Catches anything thrown downstream and hands it to onError. */
export function catchErrors<C>(onError: (err: unknown, ctx: C) => unknown): Middleware<C> {
  return async (ctx, next) => {
    try {
      await next();
    } catch (err) {
      await onError(err, ctx);
    }
  };
}

// ---------- L3: a tiny app ----------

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

/** Sets X-Response-Time after everything downstream finishes, even if it throws. */
export function timing(now: () => number = Date.now): Middleware<Context> {
  return async (ctx, next) => {
    const start = now();
    try {
      await next();
    } finally {
      ctx.headers['x-response-time'] = `${now() - start}ms`;
    }
  };
}

interface RouteDef {
  method: string;
  path: string;
  chain: Middleware<Context>[];
}

export class Group {
  constructor(
    private readonly app: App,
    private readonly prefix: string,
    private readonly middlewares: Middleware<Context>[],
  ) {}

  route(method: string, path: string, ...handlers: Middleware<Context>[]): this {
    this.app.addRoute(method, joinPath(this.prefix, path), [...this.middlewares, ...handlers]);
    return this;
  }

  get(path: string, ...handlers: Middleware<Context>[]): this {
    return this.route('GET', path, ...handlers);
  }

  post(path: string, ...handlers: Middleware<Context>[]): this {
    return this.route('POST', path, ...handlers);
  }

  group(prefix: string, ...middlewares: Middleware<Context>[]): Group {
    return new Group(this.app, joinPath(this.prefix, prefix), [...this.middlewares, ...middlewares]);
  }
}

function joinPath(a: string, b: string): string {
  const joined = `${a.replace(/\/+$/, '')}/${b.replace(/^\/+/, '')}`;
  return joined.length > 1 ? joined.replace(/\/+$/, '') : joined;
}

export class App {
  private readonly global: Middleware<Context>[] = [];
  private readonly routes: RouteDef[] = [];

  use(mw: Middleware<Context>): this {
    if (typeof mw !== 'function') throw new TypeError('middleware must be a function');
    this.global.push(mw);
    return this;
  }

  route(method: string, path: string, ...handlers: Middleware<Context>[]): this {
    this.addRoute(method, joinPath('', path), handlers);
    return this;
  }

  group(prefix: string, ...middlewares: Middleware<Context>[]): Group {
    return new Group(this, prefix, middlewares);
  }

  /** @internal */
  addRoute(method: string, path: string, chain: Middleware<Context>[]): void {
    const m = method.toUpperCase();
    if (this.routes.some((r) => r.method === m && r.path === path)) throw new Error(`duplicate route: ${m} ${path}`);
    this.routes.push({ method: m, path, chain });
  }

  async handle(req: Request): Promise<Context> {
    const ctx: Context = {
      method: req.method.toUpperCase(),
      path: joinPath('', req.path),
      status: 200,
      body: undefined,
      headers: {},
      state: {},
    };
    // Routing is the innermost "middleware", so global middleware wraps 404s too.
    const dispatchRoute: Middleware<Context> = async (c, next) => {
      const route = this.routes.find((r) => r.method === c.method && r.path === c.path);
      if (!route) {
        c.status = 404;
        c.body = 'Not Found';
        return next();
      }
      await compose(route.chain)(c, next);
    };
    try {
      await compose([...this.global, dispatchRoute])(ctx);
    } catch (err) {
      const status = (err as { status?: unknown })?.status;
      if (typeof status === 'number' && status >= 400 && status < 600) {
        ctx.status = status;
        ctx.body = (err as Error).message;
      } else {
        ctx.status = 500;
        ctx.body = 'Internal Server Error';
      }
    }
    return ctx;
  }
}
