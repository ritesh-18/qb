# 017 · Typed event emitter

**Topic:** observer pattern, TypeScript generics · **Asked at:** Microsoft, Atlassian, Adobe, Postman, BrowserStack

Build an event emitter like Node's `EventEmitter`, but type-safe: the compiler knows which payload each event carries. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 017                  # your code
npm run test:solution -- 017     # the reference solution
```

---

## L1 · `on`, `off`, `emit`

```ts
interface Events {
  login: { userId: string };
  tick: number;
}
const em = new TypedEmitter<Events>();
const stop = em.on('login', (p) => console.log(p.userId)); // p is { userId: string }
em.emit('login', { userId: 'u1' });
em.emit('tick', 'oops');   // compile error: tick carries a number
stop();                     // unsubscribe
```

- `on(event, listener)` adds a listener and returns an **unsubscribe function**. The same function may be added more than once; each registration is separate.
- `off(event, listener)` removes one registration of that function. Returns `true` if something was removed.
- `emit(event, payload)` calls the event's listeners **in the order they were added**, and returns `true` if there was at least one listener.
- `listenerCount(event)` returns the number of registrations for that event.
- **Snapshot rule:** `emit` works on a copy of the listener list taken when it starts. A listener added during an `emit` is not called by that `emit`.

## L2 · `once`, `prependListener`, wildcard

- `once(event, listener)` runs the listener at most once, then removes it. Remove it **before** calling it, so that if it emits the same event again it isn't called twice. `off(event, listener)` with the original function removes a `once` listener that hasn't fired yet.
- `prependListener(event, listener)` adds the listener at the **front** of the list.
- `onAny(listener)` is a wildcard (`'*'`) listener: it's called as `listener(eventName, payload)` for every event, **after** that event's own listeners. It returns an unsubscribe function. A wildcard listener counts when `emit` decides whether to return `true`.

## L3 · Async emit, error isolation, max-listeners warning

- Constructor options: `{ maxListeners = 10, onWarning = console.warn, onError }`.
- **Error isolation:** if a listener throws, the other listeners still run. After all of them have run:
  - with `onError`, call `onError(error, eventName)` once for each error;
  - without `onError`, throw an `AggregateError` containing every error.
- `emitAsync(event, payload, { mode = 'serial' })` returns `Promise<boolean>` (same meaning as `emit`).
  - `'serial'`: await each listener before starting the next.
  - `'parallel'`: start them all, then wait for all of them to settle.
  - Errors follow the same rules: `onError` for each, or reject with `AggregateError`.
- If `emit` (not `emitAsync`) calls a listener that returns a rejected promise, report it through `onError` when that happens. (Without `onError`, it surfaces as an unhandled rejection, like in Node.)
- **Max listeners:** when adding a listener makes an event's count go **above** `maxListeners`, call `onWarning(message)` once for that event. The message must contain the event name. `maxListeners: 0` means no limit.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
