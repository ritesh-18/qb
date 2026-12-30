# 17 · Agent tool-calling loop: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Agent loops fail in ways that look like model problems ("the model said the wrong city") but are plain code bugs.
- **Reading unfamiliar code fast.** Four files. Follow one tool call: model → `runAgent` → `runToolCalls` → `registry.execute` → `validateArgs` → handler → tool message → model.
- **Using AI critically.** Assistants know agent loops well, so they tend to suggest "rewrite it with `Promise.allSettled`" or "add a try/catch in the loop". Those work, but at the wrong layer.
- **Explaining fixes.** Every bug here is one line. The explanation is the hard part (`return` vs `return await`, which array is shared).

Interviewers score: number of bugs fixed, quality of each fix, whether you wrote a test for the tickets, and how you used the AI.

## Suggested approach for the 45 minutes

1. **(3 min)** `npm test -- 17`. Four failures in three areas: validation, the loop, parallel tools.
2. **(5 min)** Map the code. Note the contract in a comment in `registry.ts`: "execute() never throws: errors become results". Contracts like that are where bugs hide.
3. **(15 min)** Fix the validation failure, then the loop failures one by one.
4. **(15 min)** Tickets. The wallet ticket says the schema exists, so ask "is its result used?". The A/B ticket says "the second run sees the first", so ask "what is shared?".
5. Run the full suite after every fix.

## The bugs

### Bug 1 (L1): required check rejects 0, '' and false

- **Symptom:** `accepts zero, empty string and false as real values` reports three "missing required argument" errors.
- **Where:** `src/schema.ts`, `validateArgs()`.
- **Root cause:** `if (!obj[key])` is a truthiness check. `0`, `''` and `false` are real values but falsy. "Missing" means `undefined`.
- **Fix:**
  ```diff
  -    if (!obj[key]) errors.push(`missing required argument "${key}"`);
  +    if (obj[key] === undefined) errors.push(`missing required argument "${key}"`);
  ```
- **How to find it:** The failure message lists exactly the falsy fields. That pattern points straight at a truthiness check.
- **Good prompt for the AI:** "validateArgs says count: 0 is missing. Which check decides 'missing', and what should it compare against?"
- **Where AI goes wrong:** Some assistants suggest `!(key in obj)`. That's close, but `{ "city": undefined }` can't come from JSON anyway, so either is fine here. Watch for suggestions to special-case numbers (`typeof v === 'number' || !v`): that still rejects `''` and `false`.

### Bug 2 (L1): the loop makes one model call too many

- **Symptom:** `stops after maxSteps when the model keeps calling tools` expects 3 model calls and sees 4.
- **Where:** `src/agent.ts`, `runAgent()`.
- **Root cause:** `steps` is incremented at the top of the loop, so `while (steps <= maxSteps)` allows `maxSteps + 1` iterations. Off by one.
- **Fix:**
  ```diff
  -  while (steps <= maxSteps) {
  +  while (steps < maxSteps) {
  ```
- **How to find it:** Trace by hand with `maxSteps = 1`: steps 0 → 1 → 2. Two calls.
- **Good prompt for the AI:** "With maxSteps = 1, how many times does runAgent call llm.complete? Walk through the loop variable."
- **Where AI goes wrong:** Changing the start value (`let steps = 1`) also passes, but then `result.steps` is wrong by one. Check the other assertions in the test.

### Bug 3 (L2): a failing tool crashes the whole agent run

- **Symptom:** `lets the model see a tool failure and recover`: `runAgent` rejects with `courier API timed out for OD123` instead of giving the model an error message to work with.
- **Where:** `src/registry.ts`, `execute()`. The symptom appears in `runAgent`.
- **Root cause:** `try { return this.run(...) } catch { ... }`. Without `await`, `execute` returns the promise from `run` straight away and leaves the `try` block. When that promise rejects later, the `catch` is no longer active. The rejection goes up through `Promise.all` and kills the run. `return await` inside `try` is the one place where `await` before `return` changes behaviour.
- **Fix:**
  ```diff
  -      return this.run(tool, args as Record<string, unknown>);
  +      return await this.run(tool, args as Record<string, unknown>);
  ```
- **How to find it:** Read the contract comment ("execute() never throws"), then test it alone: `await registry.execute(call('c1', 'track_order', {...}))`. It rejects, so the bug is in the registry, not the loop.
- **Good prompt for the AI:** "registry.execute has a try/catch around `return this.run(...)`, but a rejected promise from the handler still escapes. Why? What's the smallest fix?"
- **Where AI goes wrong:** This is the **AI-trap bug**. Paste only the failing agent test and the usual answer is to wrap the loop's `Promise.all` in try/catch, or switch to `Promise.allSettled` in `agent.ts`. The first turns one failing tool into errors for *every* tool in that turn. The second works but duplicates error handling in the wrong layer and leaves `registry.execute` breaking its own contract for every other caller. Also, the `return-await` lint rule (`@typescript-eslint/return-await` with `in-try-catch`) exists precisely for this. Mention it.

### Bug 4 (L2): parallel results matched to the wrong call ids

- **Symptom:** `matches parallel tool results to the right call ids`: `call_delhi` gets Chennai's weather. In production the model would happily say "Delhi is 34°C".
- **Where:** `src/agent.ts`, `runToolCalls()`.
- **Root cause:** Results are `push`ed in the order the tools *finish*, then paired with calls by *index*. Delhi is slower, so Chennai's result lands at index 0.
- **Fix:**
  ```diff
  -      outputs.push(result.output);
  +      outputs[i] = result.output;
  ```
  (Or use the array returned by `Promise.all`, which keeps input order.)
- **How to find it:** The test only fails when tools take different times. Ask "what decides the order of `outputs`?" An unused `i` parameter in the callback is a hint.
- **Good prompt for the AI:** "runToolCalls runs tools in parallel. If the first call finishes last, which tool message gets which result? Fix it so results are matched by call, not by finish time."
- **Where AI goes wrong:** Assistants sometimes suggest running tools one after another (`for ... await`). That passes but makes every multi-tool turn slower. Another bad suggestion is sorting results by tool name.

### Bug 5 (L3): validation result ignored

- **Symptom:** Ticket #8812. `"500"` reaches the handler, and `1000 + "500"` is `"1000500"`.
- **Where:** `src/registry.ts`, `execute()`.
- **Root cause:** `validateArgs` returns an object `{ valid, errors }`. The code checks `if (!check)`, and an object is always truthy, so invalid arguments are never rejected. (It reads like it was written when `validateArgs` returned a boolean.) TypeScript doesn't complain because `!object` is legal.
- **Fix:**
  ```diff
  -    if (!check) return { ok: false, output: `invalid arguments: ${problems}` };
  +    if (!check.valid) return { ok: false, output: `invalid arguments: ${problems}` };
  ```
- **How to find it:** The ticket says the schema should have caught it. Call `validateArgs` directly with the logged arguments: it returns `valid: false`. So the result isn't used.
- **Good prompt for the AI:** "validateArgs returns valid: false for {amount: '500'} but the handler still runs. Look at how registry.execute uses the result."
- **Where AI goes wrong:** Assistants often suggest coercing in the handler (`Number(args.amount)`). That fixes one tool, hides the real bug, and silently accepts `"abc"` as `NaN`. The right answer is to reject and let the model retry with correct types.

### Bug 6 (L3): the caller's history array is modified

- **Symptom:** Ticket #8840. The second run sees the first run's messages.
- **Where:** `src/agent.ts`, the first line of `runAgent()`.
- **Root cause:** `const messages = options.history ?? []` uses the caller's array directly. Every `push` and `unshift` in the loop then changes the caller's history. The comment on `history` even says "Not modified".
- **Fix:**
  ```diff
  -  const messages: Message[] = options.history ?? [];
  +  const messages: Message[] = [...(options.history ?? [])];
  ```
- **How to find it:** Write the reproduction from the ticket: two runs with the same array. Then check `history.length` after one run.
- **Good prompt for the AI:** "After runAgent returns, the history array I passed in has grown. Where does runAgent mutate its input?"
- **Where AI goes wrong:** Some assistants suggest copying at the call site (`history: [...history]`) in the app code. That fixes one caller and leaves the trap for everyone else. Fix the function that breaks its contract.

## Regression tests to write

```ts
it('rejects a string amount instead of passing it to the handler', async () => {
  const handler = vi.fn(async () => 'ok');
  const registry = new ToolRegistry().register({
    name: 'top_up_wallet', description: '', handler,
    parameters: { properties: { amount: { type: 'number' } }, required: ['amount'] },
  });
  const result = await registry.execute({ id: 'c1', name: 'top_up_wallet', arguments: '{"amount":"500"}' });
  expect(result.ok).toBe(false);
  expect(handler).not.toHaveBeenCalled();
});

it('does not modify the history passed in', async () => {
  const history: Message[] = [{ role: 'user', content: 'hello' }];
  await runAgent({ llm: new ScriptedLLM([{ content: 'hi' }]), registry: new ToolRegistry(), userMessage: 'x', history });
  expect(history).toEqual([{ role: 'user', content: 'hello' }]);
});
```

## Using AI well in this round

1. **Give it the contract.** "execute() must never throw" plus the failing test gets you the `return await` answer. The test alone gets you a try/catch in the wrong file.
2. **Ask it to explain before it fixes.** "Why does this catch block not catch?" is a better question than "make this test pass".
3. **Reproduce at the lowest layer.** Call `registry.execute` or `validateArgs` directly before asking the AI about `runAgent`.
4. **Reject fixes that change performance or semantics.** Running tools sequentially, or coercing types in a handler, passes tests and makes things worse.
5. **Ask what else uses the code you're changing.** A fix in the registry protects every caller; a fix in one handler protects one.
6. **Check it didn't edit tests or helpers.** `tests/helpers.ts` defines the tool delays on purpose.
7. **Run the full suite after each fix**, and keep a one-line log per bug.

## How to test

```bash
npm test -- 17                 # visible tests against src/
npm run check -- 17            # plus the hidden-style checks
npm run test:solution -- 17    # visible tests against solution/
npm run check:solution -- 17   # everything against solution/
```

## What interviewers ask afterwards

- **How would you stop this class of bug in future?** Lint rules: `@typescript-eslint/return-await` (in-try-catch) for bug 3, `strict-boolean-expressions` for bugs 1 and 5. `readonly Message[]` on the `history` option makes bug 6 a type error.
- **Why return tool errors to the model instead of throwing?** The model can often recover: retry with different arguments, use another tool, or tell the user. Throwing ends the turn with nothing for the user.
- **What else does a production agent loop need?** A token budget as well as a step limit, a timeout per tool, idempotency for tools with side effects (a retried "top up wallet" must not pay twice), and logging of each step.
- **Should tools always run in parallel?** Only if they're independent. Read-only tools, yes. Two writes to the same resource, maybe not. Some systems mark tools as "parallel safe".
- **How do you test an agent loop without a real model?** A scripted model like `ScriptedLLM`, which replays fixed responses and records what it was sent. Then assert on the messages, not on model output.
