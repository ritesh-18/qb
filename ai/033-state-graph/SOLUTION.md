# 033 · Mini LangGraph: state graph: Solution and analysis

## Why interviewers ask this

- **Agents in production are workflows, not single prompts.** A support agent might classify the ticket, retrieve documents, draft a reply, check it, and loop back if the check fails. LangGraph (from the LangChain team), Microsoft's AutoGen and newer frameworks all describe this as a graph over shared state. If you've used one, the interviewer wants to know you understand what it does underneath. If you haven't, this shows you could build what you need.
- **It tests clean LLD:** a builder API, validation at compile time versus run time, immutability, and a small persistence interface.
- **Checkpointing is the production feature.** Long agent runs fail halfway: a timeout, a rate limit, a deploy. Without checkpoints you redo every LLM call (and pay again). With them you resume from the last good step. Checkpoints also give you "time travel" debugging and human-in-the-loop pauses (question 034).

**What they expect from a 2-year AI engineer:** a working runner with sensible validation (L1), conditional routing and reducers, and an explanation of why reducers exist (L2), and checkpoint/resume with a clear statement of what is and isn't re-run (L3). Bonus: mention that nodes with side effects must be safe to re-run (idempotent), because a crash can happen after the side effect but before the checkpoint.

## The key idea

The whole engine is one loop:

```
state = copy(input); node = next(START)
while node != END:
    update = nodes[node](state)
    state  = merge(state, update)        # reducers decide how
    node   = next(node, state)           # static edge or router
    save checkpoint {step, state, next: node}
```

Two decisions shape everything:

1. **Nodes return a partial update; they don't mutate the state.** The engine owns merging. That's what makes reducers, checkpoints and (in real LangGraph) parallel branches possible: the engine always knows what changed.
2. **A checkpoint stores `next`, not "last node run".** Resuming means "run `next`", which is unambiguous after a crash: `next` is the node that failed.

```
step 0  {log: []}          next a
step 1  {log: [a]}         next b
            b throws  ->  nothing saved
resume: latest = step 1  ->  run b, then c.   a is NOT run again.
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Nodes, static edges, run loop | One outgoing edge per node; structural errors at `compile`, routing errors at run time; `maxSteps` guard. |
| L2 | Routers and reducers | The router returns a key, and the path map makes the possible targets visible (and checkable) at compile time. |
| L3 | Checkpoints, resume, time travel | Snapshot (deep copy) after every node; the checkpointer is an interface so it can be backed by Redis or Postgres. |

### Why reducers
Without a reducer, two nodes that both return `messages` overwrite each other's lists. With `appendReducer`, each node returns just its new messages and the engine appends them. It also makes nodes simpler: a node doesn't need to read the old list to write the new one. LangGraph uses the same idea (`Annotated[list, add_messages]` in Python).

### Why validate at compile time
A typo in an edge target would otherwise only show up when that branch runs, perhaps in production on a rare path. Checking every static target and every path-map value at `compile` catches it on startup. Routers without a path map can't be checked ahead of time, which is a good reason to always give one.

### Why `maxSteps`
Conditional edges allow loops ("retry until the answer passes the check"). A router bug or a model that never passes the check would loop forever, calling the LLM each time. LangGraph has the same guard (`recursion_limit`, default 25).

### Why deep copies
If a checkpoint held a reference to the live state, a later node that pushes into an array would silently change an old checkpoint. Then "resume from step 1" would start from the wrong state. `structuredClone` on write and on read prevents this. A real checkpointer serialises to JSON, which gives the same guarantee.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The run loop and merge:

```ts
private async run(state: S, node: string, step: number, threadId?: string): Promise<S> {
  let current = node;
  while (current !== END) {
    if (step >= this.maxSteps) throw new GraphRecursionError(this.maxSteps);
    const update = await this.nodes.get(current)!(structuredClone(state));
    state = this.merge(state, update ?? {});
    step++;
    const next = this.nextAfter(current, state);
    if (threadId !== undefined) this.checkpointer!.put(threadId, { step, state, next });
    current = next;
  }
  return state;
}

private merge(state: S, update: Partial<S>): S {
  const out = { ...state };
  for (const key of Object.keys(update) as Array<keyof S>) {
    const reducer = this.reducers[key];
    out[key] = reducer ? reducer(state[key], update[key] as S[keyof S]) : (update[key] as S[keyof S]);
  }
  return out;
}
```

Resume picks a checkpoint and calls the same `run`:

```ts
const cp = fromStep === undefined ? history.at(-1) : history.find((c) => c.step === fromStep);
if (cp.next === END) return cp.state;
return this.run(cp.state, cp.next, cp.step, threadId);
```

## Complexity

- **compile:** O(N + E) for N nodes and E edges (plus path-map entries).
- **invoke:** O(steps × cost of a node) plus O(steps × size of state) for copying and checkpointing. In a real system the copying is negligible next to the LLM calls.
- **Checkpoint storage:** O(steps × size of state) per thread. Real checkpointers store diffs or only the latest N checkpoints to keep this bounded.

## Common mistakes

1. Letting nodes mutate the state object directly. Checkpoints and reducers then see changes they didn't expect.
2. Storing a reference instead of a copy in the checkpoint.
3. Saving the checkpoint **before** the node runs, with the node's name as "current". After a crash you can't tell if that node finished.
4. No step limit, so a routing bug turns into an endless, expensive loop.
5. Resuming from the latest checkpoint but restarting from `START`, which re-runs every LLM call.
6. Overwriting list fields when two nodes both add messages, because there's no reducer.
7. Treating an unknown router result as "go to END". A silent stop hides bugs. Fail loudly.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| runs nodes in order and merges | The basic loop and the partial-update model. |
| async nodes, input not mutated | Nodes can await; the caller's object is safe. |
| duplicate, reserved, second edge | Builder validation. |
| compile checks entry and unknown nodes | Structural errors fail early, at compile time. |
| no outgoing edge | A dead end fails at run time with a clear message. |
| appendReducer | The reducer helper, including `undefined`. |
| conditional loop with reducer | Routing and reducers together: the core of an agent loop. |
| router without a path map | The key is the node name. |
| unknown router result | No silent stop. |
| GraphRecursionError | The step guard works. |
| checkpoint after every node | The exact `step` and `next` values. |
| resume after a crash | Done nodes don't run again (checked with a spy). |
| resume a finished thread, unknown thread | Edge cases of resume. |
| time travel | Later history is replaced. |
| snapshots can't be tampered with | Deep copies on read and write. |
| threadId without checkpointer | A configuration error is reported. |

## How to test

```bash
cd practice/ai
npm test -- 033
npx vitest 033                  # watch mode
npx vitest run 033 -t "L2"      # one level
npm run test:solution -- 033
```

## Follow-up questions to expect

- **"A node sends an email, then the process crashes before the checkpoint. What happens on resume?"** The node runs again and sends a second email. Make side-effecting nodes idempotent: pass an idempotency key (thread id plus step) to the email service, or record "sent" in an outbox table in the same transaction.
- **"How would you run two branches in parallel?"** Allow several outgoing edges (fan-out), run the targets with `Promise.all` on copies of the state, and merge their updates with reducers. This is exactly why reducers matter: two branches writing `messages` at once must append, not overwrite. Then a join node waits for both.
- **"Where would you store checkpoints in production?"** Postgres or Redis behind the same `Checkpointer` interface, keyed by thread id and step. Keep only the latest few per thread, or move old ones to cheap storage.
- **"How is this different from a plain function that calls the steps in order?"** For a fixed sequence, it isn't much better. The graph pays off with loops, branches, resumability, pauses for human approval, and a trace of every step that you can show in a UI.
- **"How would you add streaming?"** Make `invoke` an async generator (or accept a callback) that yields after each step: the node name and the update. LangGraph offers this as `stream()`, which UIs use to show progress.
