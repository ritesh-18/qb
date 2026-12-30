# 17 · Agent tool-calling loop

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

This is the core loop of our customer-support agent. The model is called with the conversation and a list of tools; if it asks for tools, we run them (in parallel), add the results to the conversation, and call the model again until it answers. `src/llm.ts` has the message types and a `ScriptedLLM` used instead of a real model, `src/schema.ts` validates tool arguments, `src/registry.ts` registers and runs tools, and `src/agent.ts` is the loop itself.

## Your job
1. Run `npm test -- 17`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 17` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Some tests in `tests/index.test.ts` fail. Start there.

### From customers and support

> **Ticket #8812 (P1, Payments):** "A customer asked the assistant to add ₹500 to their wallet. Their balance went from ₹1000 to ₹1000500. The tool logs show the model sent `{"amount": "500"}`. Isn't the schema supposed to reject that? We've frozen the wallet tool until this is understood."

> **Ticket #8840 (ML platform team):** "We A/B test two models by running the same conversation through both: `runAgent({ llm: modelA, history })`, then `runAgent({ llm: modelB, history })`. Model B's prompt contains model A's whole turn: its tool calls and tool results. Model B's quality numbers are useless. Also our token bill for the experiment is about double what we expected."

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in `tests/` or `checks/`.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands
```bash
npm test -- 17                 # visible tests against your code in src/
npx vitest 17                  # watch mode while you work
npm run check -- 17            # visible tests + hidden-style checks
npm run test:solution -- 17    # the same tests against the reference solution
```

When you're done, read [SOLUTION.md](../answers/17-agent-tool-loop/SOLUTION.md). It contains spoilers.
