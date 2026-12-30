import { describe, it, expect, vi } from 'vitest';
import { compose, catchErrors, timing, App, type Middleware, type Context } from '../src/index';

type Log = { log: string[] };

describe('L1 · compose and the onion model', () => {
  it('runs code before next() going in and after next() coming out', async () => {
    const mw = (name: string): Middleware<Log> => async (ctx, next) => {
      ctx.log.push(`${name} in`);
      await next();
      ctx.log.push(`${name} out`);
    };
    const ctx: Log = { log: [] };
    await compose([mw('a'), mw('b'), mw('c')])(ctx);
    expect(ctx.log).toEqual(['a in', 'b in', 'c in', 'c out', 'b out', 'a out']);
  });

  it('a middleware that does not call next() stops the chain', async () => {
    const third = vi.fn();
    const ctx: Log = { log: [] };
    await compose<Log>([
      async (c, next) => { c.log.push('1'); await next(); },
      (c) => { c.log.push('2: stop'); },
      third,
    ])(ctx);
    expect(ctx.log).toEqual(['1', '2: stop']);
    expect(third).not.toHaveBeenCalled();
  });

  it('waits for async work downstream before continuing upstream', async () => {
    const ctx: Log = { log: [] };
    await compose<Log>([
      async (c, next) => { await next(); c.log.push('after'); },
      async (c) => { await new Promise((r) => setTimeout(r, 1)); c.log.push('slow'); },
    ])(ctx);
    expect(ctx.log).toEqual(['slow', 'after']);
  });

  it('calls the outer next at the end, and works with an empty list', async () => {
    const outer = vi.fn(async () => {});
    await compose<Log>([async (_c, next) => next()])({ log: [] }, outer);
    expect(outer).toHaveBeenCalledTimes(1);
    await expect(compose<Log>([])({ log: [] })).resolves.toBeUndefined();
  });

  it('rejects things that are not functions', () => {
    expect(() => compose([123 as unknown as Middleware<Log>])).toThrow(TypeError);
  });
});

describe('L2 · errors and next() misuse', () => {
  it('errors from downstream reach upstream try/catch, sync or async', async () => {
    const seen: string[] = [];
    const catcher: Middleware<Log> = async (_c, next) => {
      try { await next(); } catch (e) { seen.push((e as Error).message); }
    };
    await compose<Log>([catcher, () => { throw new Error('sync boom'); }])({ log: [] });
    await compose<Log>([catcher, async () => { throw new Error('async boom'); }])({ log: [] });
    expect(seen).toEqual(['sync boom', 'async boom']);
  });

  it('an unhandled error rejects the composed function', async () => {
    await expect(compose<Log>([async (_c, next) => next(), () => { throw new Error('nope'); }])({ log: [] })).rejects.toThrow('nope');
  });

  it('calling next() twice rejects', async () => {
    const run = compose<Log>([async (_c, next) => { await next(); await next(); }]);
    await expect(run({ log: [] })).rejects.toThrow(/next\(\) called multiple times/);
  });

  it('catchErrors hands the error and ctx to the handler and stops it from propagating', async () => {
    const onError = vi.fn((err: unknown, ctx: Log) => { ctx.log.push(`handled ${(err as Error).message}`); });
    const ctx: Log = { log: [] };
    await compose<Log>([catchErrors(onError), () => { throw new Error('x'); }])(ctx);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(ctx.log).toEqual(['handled x']);
  });

  it('a composed chain can be used as one middleware inside another', async () => {
    const ctx: Log = { log: [] };
    const inner = compose<Log>([async (c, n) => { c.log.push('i1'); await n(); }, async (c, n) => { c.log.push('i2'); await n(); }]);
    await compose<Log>([async (c, n) => { c.log.push('o1'); await n(); c.log.push('o1 out'); }, inner, (c) => { c.log.push('end'); }])(ctx);
    expect(ctx.log).toEqual(['o1', 'i1', 'i2', 'end', 'o1 out']);
  });
});

describe('L3 · app with route groups, timing, short-circuit', () => {
  it('runs global, then group, then route middleware for the matching route', async () => {
    const order: string[] = [];
    const tag = (name: string) => async (_c: Context, next: () => Promise<void>) => { order.push(name); await next(); };
    const app = new App();
    app.use(tag('global'));
    app.group('/api', tag('api-group')).get('/users', tag('route-mw'), (c) => { c.body = ['asha']; order.push('handler'); });
    app.route('GET', '/health', (c) => { c.body = 'ok'; });

    const res = await app.handle({ method: 'get', path: '/api/users' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(['asha']);
    expect(order).toEqual(['global', 'api-group', 'route-mw', 'handler']);

    order.length = 0;
    expect((await app.handle({ method: 'GET', path: '/health' })).body).toBe('ok');
    expect(order).toEqual(['global']); // group middleware only runs for its own routes
  });

  it('nested groups join prefixes and stack middleware', async () => {
    const app = new App();
    const seen: string[] = [];
    app
      .group('/api', async (_c, n) => { seen.push('api'); await n(); })
      .group('/v1/', async (_c, n) => { seen.push('v1'); await n(); })
      .post('/orders', (c) => { c.status = 201; });
    const res = await app.handle({ method: 'POST', path: '/api/v1/orders/' });
    expect(res.status).toBe(201);
    expect(seen).toEqual(['api', 'v1']);
  });

  it('unknown routes get 404, and global middleware still runs around them', async () => {
    const app = new App();
    const log = vi.fn();
    app.use(async (c, next) => { await next(); log(c.status); });
    const res = await app.handle({ method: 'GET', path: '/missing' });
    expect(res).toMatchObject({ status: 404, body: 'Not Found' });
    expect(log).toHaveBeenCalledWith(404);
  });

  it('a middleware can short-circuit with a response (auth example)', async () => {
    const app = new App();
    const handler = vi.fn((c: Context) => { c.body = 'secret'; });
    const requireAuth: Middleware<Context> = async (c, next) => {
      if (c.state.user === undefined) { c.status = 401; c.body = 'Unauthorized'; return; }
      await next();
    };
    app.group('/admin', requireAuth).get('/stats', handler);
    const res = await app.handle({ method: 'GET', path: '/admin/stats' });
    expect(res).toMatchObject({ status: 401, body: 'Unauthorized' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('timing sets x-response-time using the injected clock, even when the handler throws', async () => {
    let t = 1000;
    const app = new App();
    app.use(timing(() => t));
    app.route('GET', '/slow', () => { t += 37; });
    app.route('GET', '/boom', () => { t += 5; throw new Error('db down'); });
    expect((await app.handle({ method: 'GET', path: '/slow' })).headers['x-response-time']).toBe('37ms');
    const res = await app.handle({ method: 'GET', path: '/boom' });
    expect(res.headers['x-response-time']).toBe('5ms');
    expect(res).toMatchObject({ status: 500, body: 'Internal Server Error' });
  });

  it('errors with a status property become that response; duplicate routes are rejected', async () => {
    const app = new App();
    app.route('GET', '/item', () => { throw Object.assign(new Error('Item not found'), { status: 404 }); });
    expect(await app.handle({ method: 'GET', path: '/item' })).toMatchObject({ status: 404, body: 'Item not found' });
    expect(() => app.route('get', '/item/', () => {})).toThrow(/duplicate/);
  });
});
