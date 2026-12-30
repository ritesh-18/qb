# 041 · Dependency injection container

**Topic:** object lifetimes, graphs, framework design · **Asked at:** Microsoft (.NET), Atlassian, Google (Angular), Swiggy, any team using NestJS, Spring or Angular

Build a small dependency injection (DI) container: register how to create each service, resolve them with their dependencies, manage singleton/transient/scoped lifetimes, detect circular dependencies, and shut everything down in the right order. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 041                  # your code
npm run test:solution -- 041     # the reference solution
```

---

## L1 · Register and resolve

```ts
const CONFIG = createToken<Config>('Config');
const DB = createToken<Db>('Db');

const c = new Container();
c.register(CONFIG, { useValue: { dbUrl: 'postgres://...' } });
c.register(DB, { useFactory: (k) => new Db(k.resolve(CONFIG).dbUrl) });
c.resolve(DB);   // Db, created on first use; the same instance after that
```

- `createToken<T>(name)` returns a `Token<T>` (already in the stub). Tokens are compared by **identity**, not by name: two tokens with the same name are different.
- `register(token, provider)` returns the container (so calls can chain). A provider is either `{ useValue }` or `{ useFactory: (container) => T }`.
- `resolve(token)`: for `useValue`, return the value. For `useFactory`, call the factory **lazily** (on first resolve), passing a container it can use to resolve dependencies. Factories are **singletons** by default: called once, then the same instance is returned.
- An unknown token throws a `ResolutionError` (in the stub) with the message `No provider for <name>`.
- Registering a token again replaces its provider and forgets any cached instance.
- `has(token)` tells you if a provider exists (here or in a parent, see L2).

## L2 · Transient and scoped lifetimes, child scopes

- `useFactory` providers take `lifetime?: 'singleton' | 'transient' | 'scoped'`.
  - `transient`: a new instance on every `resolve`.
  - `scoped`: one instance per **scope**.
  - `singleton`: one instance for the container where it was **registered**, shared with all its scopes.
- `createScope()` returns a child container (for example, one per HTTP request). It can resolve everything its parents can, and can `register` its own providers, which override the parent's **only inside that scope**.
- Resolving a `scoped` service from the root container throws a `ResolutionError` containing `scope`.
- A factory receives the container that will **own** the instance: the registering container for singletons, the current scope for scoped and transient services. So a singleton that tries to depend on a scoped service fails with that error (its message contains `scoped <name>`). This prevents a long-lived object from holding on to a per-request one.

## L3 · Circular dependencies and disposal

- If resolving `A` needs `B`, which needs `C`, which needs `A`, throw a `CircularDependencyError` (in the stub) with `path = ['A', 'B', 'C', 'A']` and message `Circular dependency: A -> B -> C -> A`. A service depending on itself gives `['Self', 'Self']`. Two paths to the same dependency (a diamond) is **not** a cycle.
- After any error, the container must still work (clean up your "currently resolving" state).
- `useFactory` providers take `dispose?: (instance) => void | Promise<void>`. The container that owns an instance (see L2) records it, if it has a `dispose` hook.
- `dispose()`:
  - First disposes the scopes created from this container that are still open, newest first.
  - Then calls the dispose hooks of its own instances in **reverse creation order**, awaiting each one. (An instance's dependencies are created before it, so dependents are closed first.)
  - If hooks throw, keep going, then reject with an `AggregateError` of all the errors.
  - After disposal, `resolve`, `register` and `createScope` throw an `Error` containing `disposed`. Calling `dispose()` again does nothing.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
