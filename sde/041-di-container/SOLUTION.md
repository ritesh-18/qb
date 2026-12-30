# 041 · Dependency injection container: Solution and analysis

## Why interviewers ask this

- **You use one every day, often without knowing how it works.** NestJS, Angular, Spring, ASP.NET Core, InversifyJS and tsyringe are DI containers. When something goes wrong ("why do I have two database pools?", "why is this request's user leaking into another request?"), you need to understand lifetimes and scopes.
- **It's an LLD question with real depth.** The API is small, but you have to model a graph (dependencies), detect cycles, manage object lifetimes and shut things down in the right order.
- **It tests testability thinking.** The main reason to use DI is that tests can swap real services for fakes. Scope overrides (L2) are exactly that.

**At SDE-2 level, they expect you to:** explain the three lifetimes and when to use each, recognise the "captive dependency" bug (a singleton holding a scoped service), implement cycle detection with a useful message, and explain why shutdown runs in reverse order.

## The key idea

A container is a map from **token** to **recipe** (provider), plus caches of what has already been made.

```
root container                       request scope (child)
┌───────────────────────────┐        ┌───────────────────────────┐
│ registrations             │◄───────│ registrations (overrides) │
│   Config → useValue       │ parent │                           │
│   Db     → factory, single│        │ cache                     │
│   Repo   → factory, scoped│        │   Repo → (this request's) │
│ cache                     │        └───────────────────────────┘
│   Db → (shared pool)      │
└───────────────────────────┘
```

`resolve(token)`:

1. Find the registration, walking up through parents.
2. Decide which container **owns** the instance: the registering one for singletons, the current scope for scoped, the caller for transients.
3. If the owner has it cached, return it.
4. Otherwise push the token on the "currently resolving" stack, call the factory with the owner, pop, cache, and record the dispose hook.

**Cycle detection** is just that stack: if the token is already on it, we've gone round in a circle. The part of the stack from the first occurrence of the token, plus the token again, is the cycle path.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Tokens, `useValue`, lazy singleton factories | Typed `Token<T>` objects (identity, not strings) so `resolve` returns the right type and names can't collide. |
| L2 | Transient, scoped, child scopes, overrides | Registrations and caches per container. "Owner" decides where an instance is cached and which container its factory sees. |
| L3 | Cycles, ordered disposal | One shared resolving stack for the whole tree, cleaned up in `finally`. Each owner keeps a list of disposables in creation order and disposes in reverse. |

### Why the factory gets the owner, not the caller

Suppose `Repo` is a singleton and depends on `RequestUser`, which is scoped. If the singleton's factory received the request scope, it would resolve that request's user and keep it **forever**: every later request would see the first user. This bug is called a **captive dependency**. ASP.NET Core detects it with "scope validation". Passing the owner (root) to the singleton's factory makes the mistake fail loudly instead.

### Why reverse order on dispose

Dependencies are always created before the things that use them (the factory resolves them first). Reverse creation order therefore closes users before what they use: the repository stops before the connection pool closes, the pool closes before the config. This is the same rule as C++ destructors, Go's `defer`, and NestJS's `onModuleDestroy` / `beforeApplicationShutdown`.

### Why one shared resolving stack?

A singleton in the root can resolve something that resolves something else in a scope. If each container had its own stack, a cycle that crosses containers would never be seen. Since JavaScript factories here are synchronous, one stack per container tree is correct. (Async factories would need a stack per resolution chain, passed along explicitly.)

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
resolve<T>(token: Token<T>): T {
  const reg = this.findRegistration(token);
  if (!reg) throw new ResolutionError(`No provider for ${token.name}`);
  const p = reg.provider;
  if ('useValue' in p) return p.useValue;

  const lifetime = p.lifetime ?? 'singleton';
  let home: Container;
  if (lifetime === 'singleton') home = reg.owner;
  else if (lifetime === 'scoped') {
    if (this.isRoot) throw new ResolutionError(`Cannot resolve scoped ${token.name} from the root container; create a scope`);
    home = this;
  } else home = this;

  if (lifetime !== 'transient' && home.cache.has(token)) return home.cache.get(token) as T;

  if (this.resolving.includes(token)) {
    const start = this.resolving.indexOf(token);
    throw new CircularDependencyError([...this.resolving.slice(start), token].map((t) => t.name));
  }
  this.resolving.push(token);
  let instance: T;
  try { instance = p.useFactory(home); } finally { this.resolving.pop(); }

  if (lifetime !== 'transient') home.cache.set(token, instance);
  if (p.dispose) home.disposables.push({ instance, dispose: p.dispose });
  return instance;
}
```

## Complexity

Let `d` be the depth of the dependency chain and `s` the depth of nested scopes.

| Operation | Time | Notes |
| --- | --- | --- |
| `register` | O(1) | |
| `resolve` (cached) | O(s) | Walks up to find the registration. |
| `resolve` (new) | O(s + d) plus the dependencies' own cost | `includes` on the stack is O(d); a `Set` alongside would make it O(1). |
| `dispose` | O(instances + scopes) | Plus whatever the hooks do. |
| Space | O(registrations + cached instances) | |

## Common mistakes

1. **String tokens.** Two libraries both register `'Logger'` and one silently replaces the other, and `resolve('Logger')` returns `any`. Typed token objects fix both problems.
2. **Captive dependencies**: a singleton that holds a scoped or transient service, so request data leaks between users.
3. **Caching scoped instances in the root**, which turns them into singletons.
4. **Forgetting to pop the resolving stack when a factory throws.** The next unrelated `resolve` then reports a false cycle.
5. **Reporting a cycle without the path.** "Circular dependency detected" with no names is useless in a 200-service app.
6. **Disposing in creation order**, closing the connection pool while repositories are still flushing.
7. **Stopping at the first failing dispose hook**, leaving files, sockets and timers open.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| values and factories with dependencies | Basic resolution. |
| lazy singleton | Called once, only when needed. |
| unknown token | `ResolutionError` with the name. |
| re-register | Replaces provider and cache. |
| same-name tokens differ | Mistake 1. |
| transient | New instance every time. |
| scoped per scope | One per scope, different across scopes. |
| singletons shared across scopes | Owned by the registering container (mistake 3). |
| scoped from root | Clear error. |
| singleton can't capture scoped | Mistake 2. |
| scope override | Test-friendly overrides that don't leak to the parent. |
| cycle path | Mistake 5. |
| self-dependency, stack cleanup | Mistake 4. |
| diamond is not a cycle | Visiting a node twice isn't a cycle. |
| reverse dispose order | Mistake 6. |
| root disposes scopes first | Scopes own their instances; disposed containers refuse work. |
| failing hook | Mistake 7, `AggregateError`, idempotent `dispose`. |

## How to test

```bash
cd practice/sde
npm test -- 041
npx vitest 041                  # watch mode
npx vitest run 041 -t "L2"      # one level
npm run test:solution -- 041
```

## Follow-up questions to expect

- **"Constructor injection with decorators, like NestJS?"** Use `@Injectable()` and TypeScript's `emitDecoratorMetadata` to read constructor parameter types at runtime (`design:paramtypes`), then resolve each. It's convenient but relies on reflection metadata; interfaces have no runtime type, so you still need tokens for them.
- **"Async factories, like connecting to a database at startup?"** Add `useAsyncFactory` and `resolveAsync`, cache the **promise** (so two concurrent resolves share one connection), and resolve all async singletons during boot so request handlers only use sync resolution.
- **"How does a request scope work in an Express or Koa app?"** A middleware creates a scope per request, registers the request and user in it, stores it on `ctx`, and disposes it in `finally` after the response. `AsyncLocalStorage` can make the current scope available without passing it around.
- **"Is a DI container even needed in TypeScript?"** For small services, plain functions that take their dependencies as arguments (manual DI, "composition root" in `main.ts`) are simpler and fully type-checked. Containers pay off with many services, plugins, per-request scopes and test overrides. Saying both shows judgement.
- **"Service locator vs dependency injection?"** Passing the container into business code and calling `resolve` everywhere is the service locator pattern: dependencies become hidden. Prefer resolving at the edges (factories, the composition root) and giving classes their dependencies through the constructor.
