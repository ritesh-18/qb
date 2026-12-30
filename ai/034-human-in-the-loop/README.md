# 034 · Interrupts and approvals (human in the loop)

**Topic:** agent safety, workflows · **Why it matters:** agents that send money, emails or database writes need a person to approve the risky step. Pausing a run, waiting hours for a decision, and resuming correctly is a real backend problem.

Build a workflow runner that pauses before chosen nodes, waits for a human decision, and then continues, edits, rejects or expires. Write your code in `src/index.ts`.

```bash
npm test -- 034
npm run test:solution -- 034
```

The workflow is a **list of nodes run in order**. Each node is `{ name, run(state) }`, where `run` returns (or resolves to) a partial update that is shallow-merged into the state. Each run is identified by a `threadId`.

---

## L1 · Interrupt before a node, resume with approval

```ts
const wf = new ApprovalWorkflow<Refund>({
  nodes: [draft, refund, notify],
  interruptBefore: ['refund'],
});
await wf.start('t1', { amount: 50, steps: [] });
// { status: 'interrupted', node: 'refund', state: { amount: 50, steps: ['draft'] } }
await wf.resume('t1', { type: 'approve' });
// { status: 'done', state: { ..., steps: ['draft', 'refund', 'notify'], refunded: true } }
```

- `new ApprovalWorkflow({ nodes, interruptBefore? })`. Throw an `Error` containing `duplicate` for repeated node names, and `unknown node` if `interruptBefore` names a node that doesn't exist.
- `start(threadId, input)`: deep-copy the input and run nodes in order. **Before** running a node listed in `interruptBefore`, stop and return `{ status: 'interrupted', node, state }`. If no node interrupts, return `{ status: 'done', state }`.
  - Throw an `Error` containing `already` if this thread is already waiting for a decision.
- `resume(threadId, { type: 'approve' })`: run the paused node (don't interrupt before it again), then carry on. A later interrupt pauses again.
  - Throw an `Error` containing `no pending` if this thread isn't waiting.
- `getPending(threadId)` returns `{ node, state, since }` or `undefined`. `since` is the time of the interrupt (in L1, `Date.now()`). The `state` must be a **copy**: changing it doesn't change the stored state.
- Threads are independent.

## L2 · Edit the state on resume, and a reject path

- `{ type: 'edit', patch }`: shallow-merge `patch` into the state, then run the paused node and continue. This is how a reviewer fixes the agent's draft ("refund 100, not 500").
- `{ type: 'reject', reason? }`: don't run the paused node or anything after it. If the options have an `onReject` node, run it on the current state and merge its update. Return `{ status: 'rejected', node, state }`, with `reason` included only when one was given.
- Every decision clears the pending approval.

## L3 · Timeouts and an audit trail

New options: `now?: () => number` (default `Date.now`, used for `since` and audit times) and `timeoutMs?: number`.

- A pending approval is **expired** when `now() - since > timeoutMs` (strictly greater: exactly at the limit still counts).
- `resume` on an expired approval ignores the decision. It clears the pending approval, runs `onReject` if there is one, and returns `{ status: 'expired', node, state }`.
- `expireStale()` resolves to the thread ids it expired (in the order they were paused) and treats each one like an expired `resume`.
- `audit(threadId)` returns the thread's decision log, oldest first (`[]` for unknown threads), as **copies**. Each entry is `{ at, threadId, node, action, ... }`:
  - `interrupt` when a run pauses;
  - `approve`, `edit` (with `patch`), `reject` (with `reason` if given), each with `actor` if the decision had one;
  - `expire` with `reason: 'timeout'`.
- Leave out optional keys that have no value, so entries compare cleanly with `toEqual`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
