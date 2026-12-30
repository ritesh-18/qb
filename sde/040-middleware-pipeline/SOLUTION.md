# 040 · Middleware pipeline (Koa style): Solution and analysis

## Why interviewers ask this

- **Middleware is how every Node backend is put together.** Logging, auth, rate limiting, request ids, CORS, body parsing and error handling are all middleware in Express, Koa, Fastify hooks, NestJS interceptors and Next.js middleware. The same pattern appears in Redux middleware and gRPC interceptors.
- **`compose` is short but subtle.** About 15 lines, and it tests promises, recursion, closures and error propagation. Koa's whole core is built on this function (`koa-compose`).
- **It shows framework-level thinking.** Where does the 404 happen? Who catches errors? Why does timing need `finally`? These are the questions you face when you own a service's request pipeline.

**At SDE-2 level, they expect you to:** write `compose` from memory with the "called multiple times" guard, explain the onion model with a diagram, and design error handling and route-scoped middleware without hand-holding.

## The key idea

`dispatch(i)` runs middleware `i` and gives it `next = () => dispatch(i + 1)`. Because `next()` returns a promise that resolves only when the rest of the chain is done, code after `await next()` runs on the way **out**:

```
request ──► [ timing ──► [ auth ──► [ handler ] ──► auth ] ──► timing ] ──► response
             start clock   check user   set body    (nothing)   set header

log:  timing in → auth in → handler → auth out → timing out
```

That's the "onion": each layer wraps everything inside it. Express's `next()` doesn't return a promise, so Express middleware can't easily do work "after" the handler, which is the main reason Koa was created.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `compose`, onion order, short-circuit | Recursive `dispatch(i)`. Missing middleware at the end calls the outer `next`, so chains nest. |
| L2 | Error propagation, double `next()`, `catchErrors` | `dispatch` is `async`, so sync throws become rejections. Track the highest index called; calling an index again means `next()` was called twice. |
| L3 | App, groups, timing, 404/500 | Routing is itself the innermost middleware, so global middleware wraps 404s. Each route stores its full chain (group middleware + handlers). Errors become responses at the outermost layer. |

### The "called multiple times" guard

```ts
let lastCalled = -1;
const dispatch = async (i: number) => {
  if (i <= lastCalled) throw new Error('next() called multiple times');
  lastCalled = i;
  ...
};
```

If middleware 2 calls `next()` twice, the second call is `dispatch(3)` again, but `lastCalled` is already 3 or more. Without this guard, the handler runs twice: a payment is charged twice, or a response is written twice ("headers already sent" in Express).

`lastCalled` is created inside `run`, so each request has its own counter. Putting it outside would break concurrent requests.

### Why routing is a middleware

If routing happened before the middleware chain, a 404 would skip logging, metrics and CORS. Putting the router at the end of the global chain means every request, matched or not, goes through the same outer layers. Koa apps do exactly this with `app.use(router.routes())`.

### Why `finally` in timing

If the handler throws, code after `await next()` never runs, and the slowest, most interesting requests (the failures) would have no timing. `try/finally` records it and still lets the error continue to the error handler.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function compose<C>(middlewares: Middleware<C>[]) {
  for (const mw of middlewares) if (typeof mw !== 'function') throw new TypeError('middleware must be a function');
  return function run(ctx: C, finalNext?: Next): Promise<void> {
    let lastCalled = -1;
    const dispatch = async (i: number): Promise<void> => {
      if (i <= lastCalled) throw new Error('next() called multiple times');
      lastCalled = i;
      const fn = i === middlewares.length ? finalNext : middlewares[i];
      if (!fn) return;
      await fn(ctx, () => dispatch(i + 1));
    };
    return dispatch(0);
  };
}

// App.handle: routing is the innermost middleware, errors become responses outside everything
const dispatchRoute: Middleware<Context> = async (c, next) => {
  const route = this.routes.find((r) => r.method === c.method && r.path === c.path);
  if (!route) { c.status = 404; c.body = 'Not Found'; return next(); }
  await compose(route.chain)(c, next);
};
try { await compose([...this.global, dispatchRoute])(ctx); }
catch (err) { /* err.status (400-599) → that status and message; otherwise 500 */ }
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `compose` | O(n) to validate | Done once at startup. |
| Running a chain | O(n) calls | Plus one promise per layer. |
| `App.handle` route lookup | O(routes) | A trie (question 039) makes it O(segments). |
| Space | O(n) stack depth | Each layer is on the async call stack until it returns. |

## Common mistakes

1. **Not returning or awaiting `next()`.** `next(); ctx.log.push('out')` runs "out" before downstream finishes, and downstream errors become unhandled rejections.
2. **No guard for double `next()`**, so handlers run twice.
3. **Sync throws escaping as exceptions** instead of rejections. If `dispatch` isn't async (or doesn't wrap in `Promise.resolve().then`), `compose(...)(ctx)` can throw synchronously, and callers using `.catch()` miss it.
4. **Putting the index counter outside the per-request closure**, which breaks as soon as two requests run concurrently.
5. **Running group middleware for every route**, which, for example, puts admin auth in front of public routes.
6. **Error handler as the last middleware.** In the onion model, the error handler must be **first** (outermost) so it wraps everything else. Express does the opposite (error middleware at the end, with 4 arguments), which confuses people moving between the two.
7. **Leaking internal error messages** to clients on 500s. Only errors that are meant to be shown (with a 4xx status) should pass their message through.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| onion order | The core behaviour. |
| no next() stops the chain | Short-circuit at the `compose` level. |
| waits for async work | `next()` resolves only after downstream finishes (mistake 1). |
| outer next and empty list | Chains can nest; edge case. |
| not a function | Fail fast at startup. |
| sync and async errors caught upstream | Mistake 3. |
| unhandled error rejects | Errors aren't swallowed. |
| next() twice | Mistake 2. |
| catchErrors | The helper calls `onError` with ctx and stops propagation. |
| composed chain inside a chain | Outer `next` wiring. |
| global → group → route order | Groups only apply to their own routes (mistake 5). |
| nested groups | Prefix joining and middleware stacking. |
| 404 inside global middleware | Routing is the innermost layer. |
| auth short-circuit | Realistic use of not calling `next()`. |
| timing with a fake clock, even on error | `finally` and injected clock. |
| error with status, duplicate route | Error-to-response mapping (mistake 7). |

## How to test

```bash
cd practice/sde
npm test -- 040
npx vitest 040                  # watch mode
npx vitest run 040 -t "L2"      # one level
npm run test:solution -- 040
```

## Follow-up questions to expect

- **"How is Express different?"** Express's `next()` doesn't return a promise and errors are passed with `next(err)`. Express 5 handles rejected promises from handlers, but you still can't `await next()` to run code after the response is ready. Logging libraries hook into the response's `finish` event instead.
- **"Add per-request ids and pass them to logs and downstream calls."** A first middleware generates or reads `x-request-id`, stores it on `ctx.state`, and sets the response header. Use `AsyncLocalStorage` so loggers and HTTP clients can read it without passing `ctx` everywhere.
- **"Request timeout middleware."** Race `next()` against a timer and set 503 if the timer wins, but remember that the handler keeps running. Pass an `AbortSignal` in `ctx` so handlers can stop database queries and outgoing calls.
- **"Order of middleware in a real service?"** Request id → logging/timing → error handler → CORS → rate limit → body parsing → auth → validation → route handler. Cheap rejections (rate limit, auth) should come before expensive work (body parsing of big uploads).
- **"Performance with 30 middleware layers?"** Each layer adds a promise and a closure, which is microseconds. The real cost is usually inside middleware (parsing bodies you don't need, auth calls without caching). Fastify reduces overhead by compiling hooks and schemas up front.
