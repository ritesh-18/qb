# 15 · LLM chat context builder: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Budget bugs are arithmetic: write down what each number means and in what unit, then check each line.
- **Reading unfamiliar code fast.** Four short files. `buildContext`'s doc comment is the spec; most of the bugs break one of its bullet points.
- **Using AI critically.** This code is about LLM APIs, and an assistant will happily explain context windows to you while missing that the code mutates its input.
- **Explaining fixes.** For an AI-engineer role, expect follow-ups on token counting, tool-call message rules and what to do when a conversation doesn't fit.

What interviewers score: number of bugs fixed, smallest correct fix in the right place, a regression test for each ticket before the fix, and how you checked what the AI told you.

## Suggested approach for the 45 minutes

1. **(3 min)** `npm test -- 15`. Six failures: budget (2), order of messages, orphan tool result, mutation (2).
2. **(5 min)** Read the doc comment on `buildContext`, then the function, then `groupMessages`.
3. **(20 min)** Fix the failures. Start with the budget: it changes how much is truncated, which changes what the other tests see.
4. **(12 min)** The two tickets. Write a test for each first.
5. **(5 min)** `npm run check -- 15`, notes.

## The bugs

| # | Level | File | Short name |
| --- | --- | --- | --- |
| 1 | L1 | `builder.ts` | Budget ignores the reply reservation |
| 2 | L1 | `builder.ts` | Kept messages come out newest-first |
| 3 | L2 | `messages.ts` | Second parallel tool result split from its call |
| 4 | L2 | `builder.ts` | The "omitted" note mutates the caller's system message |
| 5 | L3 | `tokens.ts` | Token estimate counts characters, not UTF-8 bytes |
| 6 | L3 | `builder.ts` | System prompt silently dropped when the latest message doesn't fit |

### Bug 1 (L1): no room left for the reply

- **Symptom:** `inputBudget` is 600 for a 600-token window with 200 reserved for the reply. It should be 400. A reply reservation as big as the window isn't rejected.
- **Where:** `builder.ts`, first line of `buildContext`.
- **Root cause:** the context window covers prompt **and** reply. The input budget is `contextWindow - maxReplyTokens`. Filling the whole window means the model either truncates its answer or the API rejects the request.
- **Fix:**

```diff
-  const inputBudget = options.contextWindow;
+  const inputBudget = options.contextWindow - options.maxReplyTokens;
```

- **How to find it:** the assertion says `expected 600 to be 400`. Look for where `inputBudget` is set; `maxReplyTokens` is never used anywhere.
- **Good prompt for the AI:** "Where is `options.maxReplyTokens` used in builder.ts? What should `inputBudget` be according to the types file?"
- **Where AI goes wrong:** it sometimes "fixes" this in the caller, passing `contextWindow: window - reply`. The test passes only if you edit it, and every caller has to remember. Fix the one place that computes the budget.

### Bug 2 (L1): messages in reverse order

- **Symptom:** the kept messages come out newest first. The latest question (`user 41`) sits right after the system prompt instead of at the end, so the last three messages are old ones in reverse order.
- **Where:** `builder.ts`, the loop over `groups`.
- **Root cause:** the loop walks from the newest group to the oldest (correct: newest are kept first) but `push`es each one, so the kept list ends up newest-first. It needs `unshift` (or `push` then one `reverse()`).
- **Fix:**

```diff
-    kept.push(groups[i]!);
+    kept.unshift(groups[i]!);
```

- **How to find it:** print `contents(res.messages)`. They're backwards. A backward loop that builds a forward list is a classic place for this.
- **Good prompt for the AI:** "The loop goes from the last group to the first. In what order does `kept` end up?"
- **Where AI goes wrong:** it may rewrite the loop to go forwards (oldest first). Then the order is right but the builder keeps the **oldest** messages and drops the newest, which is the opposite of what a chatbot needs. The test only checks the last three messages, so make sure the fix still keeps the newest.

### Bug 3 (L2): parallel tool results split up

- **Symptom:** "never start with a tool result whose call was dropped" fails. At some window sizes the trimmed context contains `TB-1002: rider is 2 km away` as a `tool` message with no assistant tool call before it. Real chat APIs reject that with a 400.
- **Where:** symptom in `buildContext`. Cause in `messages.ts`, `answersCallIn`.
- **Root cause:** to decide whether a tool result belongs to the current group, the code looks at the **last** message of the group. After the first tool result is added, the last message is that tool result, not the assistant call, so the second result of a parallel call starts its own group. Truncation can then keep the second result and drop the call. The caller is always the **first** message of the group.
- **Fix:**

```diff
-  const caller = group[group.length - 1]!;
+  const caller = group[0]!;
```

- **How to find it:** the single-call grouping test passes; this one has two parallel calls. Print `groupMessages(...)` lengths for the history in the test: you'll see `[2, 1]` where you expected `[3]`.
- **Good prompt for the AI:** "Here is groupMessages. For an assistant message with two tool calls followed by both results, what groups does it produce? Trace `answersCallIn` for each tool message."
- **Where AI goes wrong (the AI trap):** given the failing builder test, the typical suggestion is a post-processing step in `buildContext`: "after truncation, remove any leading `tool` messages". The test passes, but now the model sees a call with only one of its two results (or loses the result it needed), and the real cause, the grouping, is still wrong for any other caller. Another suggestion is `findOrphanToolMessages` → drop them, same problem. Fix the grouping.

### Bug 4 (L2): the note is appended to the caller's system prompt

- **Symptom:** after `buildContext`, the caller's `history[0].content` has changed. Building twice gives a different result: the second has the "(Some earlier messages…)" note twice.
- **Where:** `builder.ts`, where the note is added.
- **Root cause:** `history.filter(...)` returns a new array but the **same message objects**. `systemMessages[0].content += OMITTED_NOTE` changes the caller's message. The chat app keeps its history across turns, so every turn adds another copy of the note and the system prompt keeps growing until it alone doesn't fit.
- **Fix:**

```diff
-  if (systemMessages[0]) systemMessages[0].content += OMITTED_NOTE;
-  const messages = [...systemMessages, ...keptMessages];
+  const system = systemMessages.map((m, i) => (i === 0 ? { ...m, content: m.content + OMITTED_NOTE } : m));
+  const messages = [...system, ...keptMessages];
```

- **How to find it:** a test that fails only on the *second* call is a sign of state that survives between calls. There's no module state here, so the state must be the input. `filter` and spread copy arrays, not the objects in them.
- **Good prompt for the AI:** "Does buildContext modify any object it was given? Check every assignment and `+=`."
- **Where AI goes wrong:** it may suggest `structuredClone(history)` at the top of `buildContext`. That works, but deep-copies the whole conversation on every turn to protect one field. Or it suggests checking `if (!content.endsWith(OMITTED_NOTE))` before appending, which hides the double note but still mutates the caller's data.

### Bug 5 (L3): Hindi is under-counted

- **Symptom:** ticket CS-3307. Hindi chats overflow the real context window; English chats don't.
- **Where:** `tokens.ts`, `estimateTokens`.
- **Root cause:** the estimate uses `text.length` (UTF-16 code units). Devanagari characters are 3 bytes each in UTF-8, and BPE tokenizers work on bytes, so Hindi text costs roughly 3× more tokens per character than English. The doc comment says the estimate is based on UTF-8 bytes.
- **Fix:**

```diff
-  return Math.ceil(text.length / 4);
+  return Math.ceil(Buffer.byteLength(text, 'utf8') / 4);
```

- **How to find it:** write a test with a Hindi string and compare `text.length` with `Buffer.byteLength(text)`: for `'मेरा खाना'` it's 9 vs 25. Then read the comment above the function.
- **Good prompt for the AI:** "For a Hindi string, compare `text.length` and its UTF-8 byte length. Which one does `estimateTokens` use, and which does the doc comment describe?"
- **Where AI goes wrong:** it may suggest adding a safety margin (`* 1.2`) or lowering the budget for everyone. That wastes context for English users and still under-counts Hindi by more than 2×. The real long-term answer is to use the provider's tokenizer, but the smallest correct fix is counting bytes.

### Bug 6 (L3): persona lost when a message is too long

- **Symptom:** ticket CS-3342. When the latest message alone is too big, the bot behaves like a generic assistant.
- **Where:** `builder.ts`, the `kept.length === 0` branch.
- **Root cause:** when nothing fits alongside the system prompt, the code "degrades gracefully" by sending only the latest group, **without** the system prompt. That breaks the first rule in the doc comment (system messages are always kept) and the documented contract (throw `ContextOverflowError`). The bot loses its instructions, persona and safety rules. It also sends a request that may still be too big.
- **Fix:**

```diff
   if (kept.length === 0) {
-    const latest = groups.at(-1) ?? [];
-    return { messages: latest, inputTokens: totalTokens(latest), inputBudget, droppedMessages: conversation.length - latest.length };
+    throw new ContextOverflowError(used + totalTokens(groups.at(-1) ?? []), inputBudget);
   }
```

- **How to find it:** reproduce with a 2000-token user message and a 1000-token budget. Check `res.messages[0].role`: it's `user`. Then compare with the doc comment.
- **Good prompt for the AI:** "The doc comment lists the rules of buildContext. For each rule, show me the line that enforces it."
- **Where AI goes wrong:** it may suggest truncating the user's message to fit. That can be a good product feature, but it's a design change (the user's order log is cut silently), not this bug fix. The contract says throw, and the caller decides.

## Regression tests to write

```ts
it('Hindi is estimated from UTF-8 bytes', () => {
  const hindi = 'मेरा खाना अभी तक नहीं आया';
  expect(estimateTokens(hindi)).toBe(Math.ceil(Buffer.byteLength(hindi, 'utf8') / 4));
});

it('throws instead of dropping the system prompt', () => {
  const history = [...longChat(3), user(text('Here is my full order log: ', 2000))];
  expect(() => buildContext(history, { contextWindow: 1500, maxReplyTokens: 500 }))
    .toThrow(ContextOverflowError);
});
```

## Using AI well in this round

1. **Paste the doc comment with the code.** It's the spec. Ask the AI to check the code against each bullet.
2. **Ask it to explain before it fixes**, especially for the tool-call grouping. "Trace `answersCallIn` for each tool message" finds the bug; "make the test pass" finds a filter.
3. **Ask for the smallest change.** Reject `structuredClone` of the whole history, extra post-processing passes and safety-margin multipliers.
4. **Check it didn't touch the helpers in `tests/`.** Changing `longChat` or the token sizes makes tests pass too.
5. **Run the full suite after each fix.** Fixing the budget changes how much gets truncated, which can make other failures appear or disappear.
6. **Be careful with domain knowledge.** The AI knows that APIs reject orphan tool messages. That's useful for understanding the symptom, but the bug is a one-word indexing mistake.
7. **Keep a fix log** with the rule each bug broke.

## How to test

```bash
npm test -- 15                 # visible tests against your src/
npx vitest 15                  # watch mode
npm run check -- 15            # visible tests + checks for the tickets
npm run test:solution -- 15    # reference solution
npm run check:solution -- 15   # reference solution with checks
```

## What interviewers ask afterwards

- **"Why not use the real tokenizer?"** You should when you can (tiktoken, or the provider's count-tokens endpoint), at least to calibrate. An estimate is fine for budgeting if it's conservative and tested on the languages your users write in. Always keep a margin for the chat-format overhead.
- **"What do you do when the conversation doesn't fit?"** Options, roughly in order: drop the oldest turns (this code), summarise older turns into a running summary, move long tool results to retrieval (store them and fetch on demand), and finally ask the user to shorten. Never drop the system prompt.
- **"Why must tool calls and results stay together?"** The chat format requires every tool result to answer a call in the preceding assistant message, and (for most providers) every call to have a result. Splitting them gives a 400 error, or a model that reasons about a result it never asked for.
- **"How would you test this more thoroughly?"** Property tests: for random histories and budgets, the output is within budget, starts with the system messages, has no orphan tool messages, keeps a suffix of the conversation, and doesn't modify the input.
- **"How do you stop input mutation bugs?"** Mark inputs `readonly Message[]` and `Readonly<Message>` in TypeScript (bug 4 would then fail to compile), freeze objects in tests, and add a "does not modify its input" test for every pure function.
