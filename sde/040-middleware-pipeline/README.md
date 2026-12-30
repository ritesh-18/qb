# 040 · Middleware pipeline (Koa style)

**Topic:** async control flow, composition, framework design · **Asked at:** Razorpay, PhonePe, Postman, Atlassian, Node.js-heavy product companies

Build the middleware engine behind Koa (and, in a simpler form, Express): `compose` a list of async functions into an "onion", handle errors properly, then build a tiny app with route groups, a timing middleware and short-circuit responses. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 040                  # your code
npm run test:solution -- 040     # the reference solution
```

---

## L1 · compose and the onion model

```ts
const mw = (name) => async (ctx, next) => {
  ctx.log.push(`${name} in`);
  await next();
  ctx.log.push(`${name} out`);
};
await compose([mw('a'), mw('b')])(ctx);
// ctx.log: ['a in', 'b in', 'b out', 'a out']
```

- `compose(middlewares)` returns `(ctx, next?) => Promise<void>`. It throws a `TypeError` right away if any item isn't a function.
- Each middleware is called as `mw(ctx, next)`. `next()` runs the rest of the chain and returns a promise that resolves when **everything downstream has finished**.
- A middleware that doesn't call `next()` stops the chain there.
- After the last middleware, `next()` calls the optional outer `next` passed to the composed function (so a composed chain can be used as a middleware). With no outer `next`, it resolves immediately.
- Middleware may be sync or async.

## L2 · Errors and `next()` misuse

- An error thrown in any middleware, sync or async, becomes a **rejected promise** that upstream middleware can catch with `try { await next() } catch {}`. If nobody catches it, the composed function rejects with it.
- Calling `next()` more than once in the same middleware rejects with an `Error` whose message is `next() called multiple times`.
- `catchErrors(onError)` returns a middleware that runs the rest of the chain, and if it throws, calls `onError(err, ctx)` (and awaits it) instead of letting the error propagate.

## L3 · A tiny app: route groups, timing, short-circuit

The context type is:

```ts
interface Context { method: string; path: string; status: number; body: unknown; headers: Record<string, string>; state: Record<string, unknown> }
```

- `app.use(mw)` adds global middleware (runs for every request, including 404s).
- `app.route(method, path, ...handlers)` adds a route. Matching is exact on the uppercase method and the path with trailing slashes removed. The same method and path twice throws an `Error` containing `duplicate`.
- `app.group(prefix, ...middlewares)` returns a `Group` with `route`, `get`, `post` and `group` (for nested groups). Group middleware runs **only** for routes in that group, after the global middleware and before the route's own handlers. Prefixes join cleanly: `/api` + `/v1/` + `/orders` → `/api/v1/orders`.
- `app.handle({ method, path })` creates a context (`status: 200`, `body: undefined`, empty `headers` and `state`), runs global middleware, then the route's chain, and returns the context.
  - No matching route: `status = 404`, `body = 'Not Found'`. Global middleware still wraps it (so a logger sees the 404).
  - A middleware can **short-circuit** by setting `status` and `body` and not calling `next()`.
  - An uncaught error with a numeric `status` from 400 to 599 sets that status and `body = err.message`. Any other uncaught error gives `500` and `'Internal Server Error'`. `handle` never rejects.
- `timing(now = Date.now)` returns a middleware that sets `ctx.headers['x-response-time'] = '<ms>ms'` after everything downstream has finished, **even if it threw**.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
