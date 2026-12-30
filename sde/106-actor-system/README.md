# 106 · Actor Model

**Topic:** concurrency, message passing, supervision · **Asked at:** teams that run Akka, Orleans or Erlang/Elixir systems (LinkedIn, PayPal, Discord, WhatsApp-style chat backends), and backend loops that ask "how would you avoid locks?"

Build a small actor system. An **actor** owns private state and a **mailbox**. The only way to change its state is to send it a message, and it handles its messages strictly one at a time. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 106                  # your code
npm run test:solution -- 106     # the reference solution
```

---

## L1 · Mailbox and `tell`

```ts
const system = new ActorSystem();

type Msg = { type: 'add'; n: number } | { type: 'get'; reply: (n: number) => void };

const counter = system.spawn<number, Msg>('counter', {
  initialState: () => 0,
  receive: async (state, msg) => {
    if (msg.type === 'get') { msg.reply(state); return state; }
    return state + msg.n;            // the returned value becomes the new state
  },
});

counter.tell({ type: 'add', n: 1 });  // fire and forget
counter.tell({ type: 'add', n: 2 });
await system.idle();                  // every mailbox is empty
```

- `spawn(name, props)` creates an actor and returns an `ActorRef` with `name`, `isAlive` and `tell(message)`.
  - `props.initialState()` is called once to create the actor's state.
  - `props.receive(state, message, ctx)` handles one message and returns the new state (or a promise of it).
- `tell(message)` puts the message in the mailbox and **returns at once**. `receive` must never run inside `tell` itself. Start processing on a later microtask.
- **One message at a time.** If `receive` is async, the next message must not start until the previous `receive` has settled. Messages are processed in the order they were sent.
- If `receive` throws or rejects, the actor carries on with the next message (L3 refines what happens to its state).
- Spawning a second live actor with the same name throws an `Error` whose message contains `already taken`.
- `idle()` returns a promise that resolves once no actor has queued messages and none is processing one. It resolves at once if nothing is happening.

## L2 · `ask`, state isolation and stopping

- `ask(ref, build, timeoutMs?)` is request/response on top of `tell`. `build(reply)` receives a reply function and returns the message to send. The promise resolves with the first value passed to `reply`.
  - If no reply arrives within `timeoutMs` (default: the system's `askTimeoutMs` option, which defaults to 1000), reject with `AskTimeoutError`. Later calls to `reply` are ignored and must not throw.
  - Asking an actor that is already stopped rejects at once with `ActorStoppedError`.
- Each actor gets its **own** state from its own call to `initialState()`. Two actors spawned from the same props never share state.
- `stop(ref)` stops an actor:
  - `isAlive` becomes `false` and the name can be reused by a new `spawn`.
  - Messages still in its mailbox, and every message told to it later, are pushed to `system.deadLetters` as `{ actor, message }`, in order.
  - A message that is already being processed is allowed to finish, but its result is thrown away.

## L3 · Supervision

`props.supervisor = { strategy, maxRestarts = 3, withinMs = 60_000 }` decides what happens when `receive` throws. The default strategy is `'restart'`. The system takes `now?: () => number` (default `Date.now`) and `onLifecycle?: (event) => void`, where an event is `{ actor, type: 'restarted' | 'stopped' | 'escalated', error? }`.

- **`restart`**: drop the failing message, replace the state with a fresh `initialState()`, emit `restarted` (with the error), and continue with the next message. If the actor has already restarted `maxRestarts` times within the last `withinMs` milliseconds (a restart at time `t` counts while `now - t < withinMs`), **stop** it instead.
- **`stop`**: stop the actor, exactly like `system.stop`.
- **`escalate`**: emit `escalated`, stop the actor, then treat the same error as a failure **of its parent**, handled by the parent's own strategy. The parent handles it before its next user message. An escalating top-level actor just stops.
- `ctx.spawn(name, props)` inside `receive` creates a **child** actor. Stopping an actor stops all its children first.
- Every stop emits a `stopped` event.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
