# 034 · Interrupts and approvals (human in the loop): Solution and analysis

## Why interviewers ask this

- **Every serious agent product has an approval step.** Coding agents ask before running a shell command, support agents ask before issuing a refund, and email assistants show a draft before sending. LangGraph has `interrupt_before` and `interrupt()` for exactly this; OpenAI's and Anthropic's agent tooling has permission prompts for tool calls.
- **It's a state-machine and persistence problem in disguise.** The run stops, a person decides minutes or days later, possibly on another server, and the run must continue exactly where it stopped, with the decision recorded.
- **It touches safety and compliance.** Who approved this refund, when, and did they change the amount? An audit trail answers that. Timeouts stop forgotten requests from being approved weeks later on stale data.

**What they expect from a 2-year AI engineer:** a clear pause/resume model (L1), the three decisions a reviewer really makes (approve, edit, reject) (L2), and the production concerns: expiry, an append-only audit log, and copies so nothing outside can change stored state (L3). Mention that in production the pending state lives in a database, not in memory.

## The key idea

A pause is just **saved position + saved state**. Resuming reads both and continues the same loop.

```
nodes:   draft ─► [refund] ─► notify        [ ] = interruptBefore
start:   draft runs ─► reach refund ─► SAVE {index: 1, state, since}  ─► return "interrupted"
                                     ...hours pass...
resume(approve): load {index: 1} ─► run refund (no second pause) ─► notify ─► "done"
resume(edit):    state = {...state, ...patch} ─► same as approve
resume(reject):  skip refund and notify ─► run onReject ─► "rejected"
late resume:     now - since > timeoutMs ─► ignore decision ─► onReject ─► "expired"
```

The flag "don't interrupt before the first node of this resumed run" is the small detail that makes approve work. Without it, resuming pauses again at the same node forever.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Pause before a node, approve to continue | Store `{ index, state, since }` per thread; resume skips the interrupt check for the approved node only. |
| L2 | Edit and reject | Edit is "patch then approve"; reject runs a separate cleanup path, never the guarded node. |
| L3 | Expiry and audit | Expiry is checked when a decision arrives **and** by a sweep; the log is append-only and returned as copies. |

### Interrupt **before**, not after
The risky action has to happen **after** the approval, so the pause goes before the node that has the side effect. If you interrupt after it, the human approves something that has already happened.

### Why edit matters
In practice, reviewers rarely approve or reject outright. They fix the details: a lower amount, a softer sentence in an email. If the only options are approve and reject, people reject and redo the work by hand, and the agent becomes useless. Keep the patch in the audit log so you can see what the agent proposed versus what was sent.

### Why expire instead of approving late
The state was captured when the run paused. If someone approves three weeks later, the refund may already have been handled another way, or the customer's account may be closed. Expiring forces a fresh run with current data. Run `onReject` on expiry so the user is told ("your request timed out") instead of waiting forever.

Checking on `resume` alone isn't enough: a thread nobody answers stays pending forever. The `expireStale` sweep (run from a cron job or a scheduled queue message) handles those.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The heart is one loop shared by `start` and `resume`:

```ts
private async runFrom(threadId: string, start: number, state: S, approvedFirst: boolean) {
  for (let i = start; i < this.nodes.length; i++) {
    const node = this.nodes[i]!;
    const alreadyApproved = approvedFirst && i === start;
    if (this.interruptBefore.has(node.name) && !alreadyApproved) {
      this.pending.set(threadId, { index: i, state, since: this.now() });
      this.record({ threadId, node: node.name, action: 'interrupt' });
      return { status: 'interrupted', state: structuredClone(state), node: node.name };
    }
    state = { ...state, ...(await node.run(structuredClone(state))) };
  }
  return { status: 'done', state };
}
```

And `resume` decides what to do with the decision:

```ts
const p = this.pending.get(threadId);
if (!p) throw new Error(`no pending approval for thread "${threadId}"`);
if (this.isExpired(p)) return this.expire(threadId, p);   // late: decision ignored
this.pending.delete(threadId);
if (decision.type === 'reject') { /* audit, run onReject, return 'rejected' */ }
if (decision.type === 'edit') state = { ...state, ...decision.patch };
return this.runFrom(threadId, p.index, state, true);
```

## Complexity

- **start / resume:** O(number of nodes run), plus the cost of copying the state at each step.
- **expireStale:** O(P) for P pending threads. In a database, an index on `since` makes it O(expired) instead.
- **audit:** O(entries) per call, because it returns copies.

## Common mistakes

1. Interrupting **after** the risky node, so the approval comes too late.
2. Re-interrupting at the same node on resume, so approval never makes progress.
3. Running the rest of the workflow after a reject.
4. Applying a decision that arrives after the timeout.
5. Returning the internal state object from `getPending`, so a UI that edits its form state silently changes the stored state.
6. Keeping pending approvals only in memory. A deploy or crash loses every request that's waiting. Persist them.
7. An audit log that can be changed: returning the internal array, or allowing updates and deletes. An audit log must be append-only.
8. Not recording **who** decided. "The refund was approved" isn't useful in an incident review without a name.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| runs until the interrupt | The guarded node is not run before approval (spy). |
| approve continues to the end | The resumed node runs once, and pending is cleared. |
| threads are independent | Per-thread storage. |
| error cases | `no pending`, `already`, `unknown node`, `duplicate`. |
| no interrupts | The plain path still works. |
| edit | The node sees the patched state. |
| reject, with and without onReject | The guarded node never runs; the cleanup path does. |
| several interrupts | Each needs its own approval. |
| pending state is a copy | Callers can't change stored state. |
| late decision expires | The decision is ignored and the node never runs. |
| exactly at the timeout | The boundary is strictly greater-than. |
| expireStale | Only overdue threads; the reject path runs. |
| audit entries | Exact times, actors and the patch. |
| reject, expire and immutability | Every decision type is logged; the log can't be changed from outside. |

## How to test

```bash
cd practice/ai
npm test -- 034
npx vitest 034                  # watch mode
npx vitest run 034 -t "L2"      # one level
npm run test:solution -- 034
```

## Follow-up questions to expect

- **"How does this work across several servers?"** Store the pending record (thread id, node, serialised state, since, status) in a database. `resume` must claim it atomically, for example `UPDATE ... SET status = 'deciding' WHERE id = ? AND status = 'pending'`, so two reviewers clicking at once can't both run the refund.
- **"How do you notify the reviewer?"** When the run pauses, publish an event (Slack message, email, a row in an approvals queue UI) with a link that carries the thread id. The decision comes back through an authenticated endpoint that calls `resume`.
- **"Which actions need approval?"** Ones that are hard to reverse or affect other people: payments, sending messages, deleting data, production changes. Read-only tools usually don't. Some teams use thresholds: refunds under a small amount go through, larger ones need a person.
- **"Could an LLM approve instead of a human?"** For low-risk cases, a second model or a rule engine can act as a first reviewer and escalate only uncertain cases. Keep a human for anything irreversible, and log which reviewer (person or model) made the decision.
- **"What if the state changed while waiting?"** Re-check preconditions in the guarded node itself (is the order still refundable?) instead of trusting the snapshot. The approval says "do it if it's still valid", not "do it regardless".
