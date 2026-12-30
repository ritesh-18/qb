# 033 · Mini LangGraph: state graph

**Topic:** agent orchestration · **Why it matters:** LangGraph, and most agent frameworks built since, model an agent as a graph of steps over shared state. Building one shows you what "checkpointing", "reducers" and "conditional edges" actually do.

Build a small state-graph engine: nodes are functions that read the state and return a partial update, edges decide which node runs next. Write your code in `src/index.ts`.

```bash
npm test -- 033
npm run test:solution -- 033
```

`START`, `END` and `GraphRecursionError` are given in the starter.

---

## L1 · Nodes and edges executing over state

```ts
type S = { n: number };
const app = new StateGraph<S>()
  .addNode('inc', (s) => ({ n: s.n + 1 }))
  .addNode('double', (s) => ({ n: s.n * 2 }))
  .addEdge(START, 'inc')
  .addEdge('inc', 'double')
  .addEdge('double', END)
  .compile();

await app.invoke({ n: 3 }); // { n: 8 }
```

- `addNode(name, fn)`: `fn(state)` returns (or resolves to) a `Partial<S>`. Throw an `Error` containing `reserved` for the names `START` or `END`, and one containing `duplicate` for a name used twice. Returns `this`.
- `addEdge(from, to)`: `from` may be `START`; `to` may be `END`. Each node has **at most one** outgoing edge (static or, in L2, conditional). A second one throws an `Error` containing `already has`.
- `compile({ maxSteps? })` returns a `CompiledGraph`. It throws:
  - an `Error` mentioning `START` if there's no edge from `START`;
  - `unknown node "<name>"` if an edge (or an L2 path map) points at, or starts from, a node that doesn't exist.
- `invoke(input)`: deep-copy the input (`structuredClone`) so the caller's object is never changed. Run nodes along the edges until `END`. **Merge** each update into the state with a shallow overwrite of the keys it returns. Return the final state.
- A node with no outgoing edge fails at run time with an `Error` containing `no outgoing edge`.
- Count node runs. When the count reaches `maxSteps` (default 25) and the graph still hasn't reached `END`, throw `GraphRecursionError`.

## L2 · Conditional edges and reducers

- `addConditionalEdges(from, router, pathMap?)`: after `from` runs, call `router(state)`, which returns a key. With a `pathMap`, the next node is `pathMap[key]`. Without one, the key **is** the node name (or `END`). An unknown result throws `unknown node "<key>"` at run time.
- `new StateGraph<S>({ reducers })`: a reducer per key, `(current, update) => next`. Keys with a reducer are combined instead of overwritten.
- Export `appendReducer(current, update)`, which concatenates two arrays and treats `undefined` as `[]`. It's the usual reducer for a `messages` list.

## L3 · Checkpoints per step, and resume

```ts
type Checkpoint<S> = { step: number; state: S; next: string };
```

- `MemoryCheckpointer` with `put(threadId, cp)`, `list(threadId)` (oldest first, `[]` if none) and `clear(threadId)`. Store and return **deep copies**, so changing a returned checkpoint (or the live state) never changes what's stored.
- `compile({ checkpointer })`. Then `invoke(input, { threadId })`:
  - clears that thread's history, then saves `{ step: 0, state: input, next: <first node> }`;
  - after each node, saves `{ step, state, next }`, where `step` counts nodes run so far and `next` is the node that runs next (or `END`).
- `resume(threadId, { fromStep? })`:
  - Without `fromStep`, continue from the **latest** checkpoint: run `next` and onwards. If `next` is `END`, just return its state. This is how you recover after a node throws: the nodes that already finished are **not** run again.
  - With `fromStep`, continue from that checkpoint instead ("time travel"). Delete the later checkpoints first, because the new run writes its own.
  - No checkpoints for the thread: throw an `Error` containing `no checkpoint`.
- `getHistory(threadId)` returns `list(threadId)`.
- Passing a `threadId` (or calling `resume` or `getHistory`) on a graph compiled without a checkpointer throws an `Error` mentioning `checkpointer`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
