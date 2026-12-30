# 106 · Actor Model: Solution and analysis

## Why interviewers ask this

- **It tests whether you understand that a queue can replace a lock.** Shared mutable state needs protection. You can protect it with a lock around every access, or you can give the state a single owner and send that owner messages. The actor model is the second option. Interviewers want to hear you explain why "one message at a time" makes data races impossible inside an actor.
- **It shows up in real systems.** WhatsApp and Discord built on Erlang and Elixir, where every chat session or guild is a process with a mailbox. Akka (JVM) and Microsoft Orleans (.NET, used for Halo's online services) run large actor systems. Even without a framework, "one goroutine owns this map, everyone else sends it messages on a channel" is the same pattern.
- **Supervision is the part people forget.** Erlang's "let it crash" approach only works because a supervisor decides what to do with a failed process. The interviewer will ask what happens to the state after an exception, and how you stop an actor that crashes in a tight loop.

**At SDE-2 level, they expect you to:** build the mailbox and drain loop correctly (L1), add request/response with a timeout without leaking timers (L2), and explain restart, stop and escalate with sensible limits (L3). You should be able to compare it with locks in Java or Go and say when you'd pick each.

## The key idea

Each actor has a mailbox and **at most one drain loop**. `tell` only pushes and makes sure a loop is running:

```
 tell(m1) tell(m2) tell(m3)
     │       │       │
     ▼       ▼       ▼
 mailbox: [ m1 | m2 | m3 ]          running = true
                 │
                 ▼  drain loop (one per actor)
     state = await receive(state, m1)
     state = await receive(state, m2)   ← cannot start until m1 has settled
     state = await receive(state, m3)
     mailbox empty → running = false
```

The `running` flag is the whole trick. Without it, two `tell`s would start two loops, both would `await` in the middle of `receive`, and the counter test would lose updates exactly as two threads would.

`ask` is built on top of `tell`: the message carries a `reply` callback, and a timer rejects the promise if nobody calls it.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | mailbox, `tell`, `idle` | One drain loop per actor, guarded by a `running` flag. Start it with `queueMicrotask` so `tell` never runs `receive` inline. `receive` returns the new state, so state is a value the actor owns. |
| L2 | `ask`, isolation, `stop`, dead letters | `ask` = `tell` + reply callback + timer, with a `settled` flag so a late reply or late timer does nothing. `initialState` is a **factory**, so every actor and every restart gets a fresh object. Undeliverable messages go to `deadLetters`, never silently vanish. |
| L3 | supervision, children | All failures go through one `handleFailure`. Restarts are counted in a sliding window. Escalation is delivered to the parent as a **system message** that jumps ahead of user messages, so the parent handles it between messages, never in the middle of one. |

### Why `initialState` is a function, not a value

If props held `initialState: []`, every actor spawned from those props would share the same array, and a restart would "reset" to the array that was already mutated. A factory gives each actor, and each restart, its own fresh state. Akka does the same thing with `Props`, which describe how to create an actor, not an actor instance.

### Why the failure goes to the parent's mailbox

The parent might be in the middle of an `await` in its own `receive` when the child fails. If we reset the parent's state right then, the in-flight `receive` would finish and overwrite the reset state with stale data. Putting the failure in a priority queue that the drain loop checks first means the parent is only ever touched between messages. Akka has the same split: system messages (supervision, stop) are handled before ordinary ones.

### Why a restart window

Without a limit, an actor that fails on every message (bad config, a database that's down) restarts forever and burns CPU. Erlang supervisors are configured exactly this way, with `intensity` (maximum restarts) and `period` (the window in seconds). If the limit is hit, the supervisor gives up and fails itself, which escalates the problem one level up. After the window slides past, the actor earns its budget back.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
tell(message: M): void {
  if (!this.alive) return this.sys.deadLetter(this.name, message);
  this.mailbox.push(message);
  this.schedule();
}

private schedule(): void {
  if (this.running) return;            // the existing loop will see the new message
  this.running = true;
  this.sys.busy(+1);
  queueMicrotask(() => void this.drain());
}

private async drain(): Promise<void> {
  try {
    while (this.alive) {
      if (this.failures.length > 0) { this.handleFailure(this.failures.shift()); continue; }
      if (this.mailbox.length === 0) break;
      const message = this.mailbox.shift() as M;
      try {
        const next = await this.props.receive(this.state, message, this.ctx);
        if (this.alive) this.state = next;     // a stopped actor's result is thrown away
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
  const sup = { strategy: 'restart', maxRestarts: 3, withinMs: 60_000, ...this.props.supervisor };
  if (sup.strategy === 'restart') {
    const now = this.sys.now();
    this.restartTimes = this.restartTimes.filter((t) => now - t < sup.withinMs);
    if (this.restartTimes.length >= sup.maxRestarts) return this.sys.stop(this);
    this.restartTimes.push(now);
    this.state = this.props.initialState();
    this.sys.emit({ actor: this.name, type: 'restarted', error });
  } else if (sup.strategy === 'stop') {
    this.sys.stop(this);
  } else {
    this.sys.emit({ actor: this.name, type: 'escalated', error });
    this.sys.stop(this);
    this.parent?.childFailed(error);
  }
}
```

And `ask`:

```ts
return new Promise<R>((resolve, reject) => {
  let settled = false;
  const message = build((value) => {
    if (settled) return;
    settled = true; clearTimeout(timer); resolve(value);
  });
  const timer = setTimeout(() => {
    if (settled) return;
    settled = true; reject(new AskTimeoutError(ref.name, timeoutMs));
  }, timeoutMs);
  ref.tell(message);
});
```

## JavaScript vs real threads (Java and Go)

This is the comparison interviewers ask about most for this question.

| | This TypeScript version | Java (Akka, or hand-rolled) | Go |
| --- | --- | --- | --- |
| What runs a mailbox | One async drain loop on the single JS thread | A thread pool (dispatcher) schedules each actor's mailbox; only one thread runs a given actor at a time | One goroutine per actor, reading from a channel |
| Why there are no races inside an actor | Only one drain loop per actor, and JS runs one callback at a time | The dispatcher guarantees one thread per actor at a time, and the mailbox handoff gives a *happens-before* edge, so the next thread sees the previous one's writes | One goroutine owns the state; the channel send/receive is the synchronisation point |
| Where real parallelism comes from | None inside one process. Use worker threads or more processes | Many actors run in parallel on many cores | Many goroutines run in parallel on `GOMAXPROCS` cores |
| The mailbox itself | A plain array, safe because there's one thread | Must be a concurrent queue (Akka's default mailbox is a lock-free `ConcurrentLinkedQueue`) | A buffered channel, already thread-safe |
| `ask` | Promise + `setTimeout` | `CompletableFuture` with `orTimeout`, or Akka's `ask` pattern | A reply channel in the message plus `select` with `time.After` |

Two points to make out loud:

1. **In JavaScript, the actor protects you from interleaving at `await` points, not from parallel threads.** The counter test fails with a naive design because `receive` reads the state, awaits, and writes it back, and another message runs during the await. That's a logical race, and it's the same bug a Java programmer gets from two threads.
2. **In Java, the queue must be thread-safe and the state must be visible across threads.** An actor may run on thread 3 for one message and thread 7 for the next. Akka relies on the memory barriers in its mailbox to make that safe, so your actor code can use plain fields. In Go you'd write:

```go
func counter(inbox <-chan Msg) {
    state := 0                      // owned by this goroutine only
    for msg := range inbox {        // one message at a time
        switch m := msg.(type) {
        case Add: state += m.N
        case Get: m.Reply <- state
        }
    }
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `tell` | O(1) amortised | Array push. `shift()` is O(n) in theory; use a ring buffer or linked queue for very long mailboxes. |
| processing a message | O(1) overhead plus the cost of `receive` | |
| `ask` | O(1) plus one timer | |
| `stop` | O(mailbox + descendants) | Moves queued messages to dead letters and stops the whole subtree. |
| restart check | O(maxRestarts) | The window list never holds more than `maxRestarts` entries. |
| Space | O(actors + queued messages) | |

## Common mistakes

1. **Starting a new loop on every `tell`.** Without the `running` flag, two loops process the same mailbox at once and the actor loses its one-at-a-time guarantee.
2. **Running `receive` synchronously inside `tell`.** Then an actor that tells itself recurses, and the caller's code runs in the middle of the actor's work.
3. **Sharing state through props.** `initialState: {}` instead of `() => ({})` makes every actor and every restart share one object.
4. **Forgetting to clear the `ask` timer.** Thousands of successful asks leave thousands of live timers, and a late reply after the timeout tries to resolve twice.
5. **Not guarding late results after a stop.** A message in flight when the actor stops must not write state or reply as if nothing happened.
6. **Unlimited restarts.** A poison message or a dead dependency causes a restart storm. Always cap restarts in a time window.
7. **Leaking children.** If the parent stops but the children keep running, you have orphans holding resources that nobody supervises.
8. **Swallowing undeliverable messages.** Dead letters are the first place you look when "the message just vanished".

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| processes messages in order | FIFO mailbox. |
| one message at a time, even when async | Uses two deferred promises. Releasing the second gate first must not let message 1 start. This catches mistake 1. |
| 100 messages, no lost updates | `receive` awaits between reading and writing state. Only a single drain loop gets 100. |
| `tell` returns before processing | Catches mistake 2. |
| duplicate name | Names are addresses, so they must be unique while alive. |
| failing message does not block the queue | The drain loop must survive an exception. |
| `ask` after earlier messages | `ask` goes through the same mailbox, so it sees the result of earlier `tell`s. |
| `ask` timeout with fake timers | Deterministic timeout at exactly 500 ms, and a late reply is a no-op (mistake 4). |
| own state per actor | Catches mistake 3. |
| `stop` and dead letters | Queued and later messages are kept, in order. The in-flight message is allowed to finish. |
| `ask` to a stopped actor | Fails fast instead of waiting for a timeout. |
| restart resets state | The failing message is dropped and the state goes back to `initialState()`. |
| restart window, both directions | Injected clock: two restarts then a stop within 999 ms, but a restart is allowed again at 1000 ms. |
| stop strategy | The first failure stops the actor. |
| escalate | The child stops, the parent restarts, and the events come in the right order. |
| stopping a parent stops children | Catches mistake 7. |

## How to test

```bash
cd practice/sde
npm test -- 106
npx vitest 106                  # watch mode
npx vitest run 106 -t "L2"      # one level
npm run test:solution -- 106
```

## Follow-up questions to expect

- **"How is this different from a mutex around the state?"** A mutex makes callers wait for the lock, and they can deadlock if they take two locks in different orders. An actor makes callers send a message and move on. Two actors waiting on each other's `ask` can still deadlock, but you see it as a timeout rather than a frozen thread. Actors also give you a natural place for supervision and back-pressure.
- **"The mailbox grows without limit. What do you do?"** Use a bounded mailbox. When it's full, either make the sender wait (back-pressure), drop the newest or oldest message, or reject the `tell`. Akka offers bounded mailboxes, and Go channels have a fixed capacity. Also alert on mailbox length, since it's the best early sign that an actor is too slow.
- **"How would this work across machines?"** An `ActorRef` becomes an address (node + name). `tell` serialises the message and sends it over the network. Now messages can be lost or duplicated, so you need acknowledgements or idempotent handlers. Akka Cluster and Orleans also handle placement: which node hosts which actor, and moving actors when a node dies. Orleans "virtual actors" are activated on demand, so callers never spawn them.
- **"What happens to the message that caused the crash?"** By default it's dropped, as here. If it might be a poison message, log it with the error and put it in a dead-letter queue for inspection. Retrying it automatically just crashes the actor again.
- **"How do you test actor code?"** Make processing observable (`idle()`), inject the clock, and use fake timers for timeouts, as these tests do. Akka has a `TestProbe` for the same reason. Never test with `sleep(100)`.
- **"When would you not use actors?"** For simple CRUD on a database that already handles concurrency with transactions, actors add moving parts for no gain. They pay off when you have many long-lived, stateful entities (sessions, games, devices, chat rooms) that each receive a stream of events.
