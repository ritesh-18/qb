# 093 · Rolling Summarizer Scheduler: Solution and analysis

## Why interviewers ask this

- **Every serious chat product has this problem.** Support bots, coding assistants and companion apps all have conversations longer than the context window. The options are: drop old turns (cheap, forgetful), retrieve old turns (needs a vector store), or summarize them (what this question builds). LangChain's `ConversationSummaryBufferMemory` and many in-house chat backends work this way.
- **It mixes LLM work with plain engineering.** The LLM call is one line. The hard part is the scheduling: when to trigger, what to keep verbatim, what to do when the LLM call fails, and how to stop two summaries running at once.
- **It tests judgment about information loss.** A summary is lossy. The user's name, a budget, an allergy or "never use library X" must not be lost. Pinned facts are the simple answer.

**What's expected from a 2-year AI engineer:** a correct trigger with a recent-turns window and safe failure handling (L1), a sensible way to stop the summary list itself from growing forever and to avoid races (L2), and a clear story for facts that must survive (L3). You should also be able to talk about the cost of summarization calls and the quality risk of summarizing summaries.

## The key idea

Split the memory into three bands and only ever compress the middle one:

```
┌──────────────┬───────────────────────────┬──────────────────────┐
│ pinned facts │ summaries (oldest first)  │ recent turns         │
│ verbatim,    │ L2  L1  L0  L0            │ last keepRecent turns│
│ never lost   │ lossy, cheap              │ verbatim             │
└──────────────┴───────────────────────────┴──────────────────────┘
       ▲                ▲                               │
       │                └── older turns are summarized ─┘
       └── pinned turns are lifted out first
```

The **trigger** is a budget check after each add: if the total is over `maxTokens`, summarize everything except the last `keepRecent` turns in **one** LLM call. Batching matters: summarizing one turn at a time costs one LLM call per message, which is slow and expensive.

**Summaries of summaries** (L2) work like a binary counter. With `fanout = 2`, seven leaf summaries become one level-2 (4 turns), one level-1 (2 turns) and one level-0 (1 turn). The number of summaries stays logarithmic in the length of the conversation.

```
adds:     1    2       3          4
L0:      [a]  [a b]→  [c]        [c d]→
L1:            [ab]   [ab]       [ab cd]→
L2:                               [abcd]
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Threshold trigger, recent window | Summarize once per add, in one batch. Remove turns **after** the summary exists. |
| L2 | Hierarchy, serialization | Merge `fanout` summaries of the same level, cascading. A promise queue serializes `add`. |
| L3 | Pinned facts | Lift pinned turns out before summarizing, pass pinned facts to every call, cap them. |

**Remove turns only after the LLM succeeds.** If you remove first and the LLM call fails, those turns are gone for good. The solution computes the batch, awaits the summary, and only then splices `recent`.

**Why serialize `add`?** A web server may handle two messages from the same conversation at once (a double-click, a retry). Without serialization, two `add` calls both see "over budget", both summarize the same turns, and you end up with duplicate summaries or lost turns. The queue (`this.queue = this.queue.then(...)`) is the in-process fix. Across servers you'd use a per-conversation lock or a job queue keyed by conversation id.

**Why pass the pinned list to the summarizer?** So the prompt can say "these facts are already stored, don't repeat them", which keeps summaries short, and "don't contradict them".

**The quality trade-off of hierarchy:** each level is a summary of a summary, so detail drops at every level, a bit like a game of telephone. That's acceptable for old context. Pinned facts are the safety net for details that must survive.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The heart of `add`:

```ts
add(turn: Turn): Promise<void> {
  const run = this.queue.then(() => this.doAdd({ ...turn }));
  this.queue = run.catch(() => undefined); // one failure must not block later adds
  return run;
}

private async doAdd(turn: Turn): Promise<void> {
  this.recent.push(turn);
  if (this.tokens() <= this.opts.maxTokens || this.recent.length <= this.opts.keepRecent) return;

  const older = this.recent.slice(0, this.recent.length - this.opts.keepRecent);
  const texts: string[] = [];
  for (const t of older) {
    if (t.pinned && (this.pinned.includes(t.content) || this.fitsPinned(t.content))) {
      if (!this.pinned.includes(t.content)) this.pinned.push(t.content);
    } else texts.push(`${t.role}: ${t.content}`);
  }
  if (texts.length > 0) {
    const text = await this.opts.summarize({ texts, level: 0, pinned: [...this.pinned] });
    this.summaries.push({ level: 0, text, turns: texts.length });
  }
  this.recent.splice(0, older.length);  // only now are the old turns dropped
  await this.rollUp(0);
}
```

And the cascade:

```ts
for (let l = level; ; l++) {
  const group = this.summaries.filter((s) => s.level === l);
  if (group.length < this.opts.fanout) return;
  const text = await this.opts.summarize({ texts: group.map((s) => s.text), level: l + 1, pinned: [...this.pinned] });
  const at = this.summaries.indexOf(group[0]!);
  this.summaries = this.summaries.filter((s) => s.level !== l);
  this.summaries.splice(at, 0, { level: l + 1, text, turns: group.reduce((n, s) => n + s.turns, 0) });
}
```

## Complexity

Let `n` be the number of stored items (pinned, summaries, recent).

- **tokens():** O(n) calls to `countTokens`. In production, cache each item's count when you store it, so this becomes O(1).
- **add:** O(n) bookkeeping plus at most `1 + levels` LLM calls. With fanout `f`, levels are about `log_f(turns)`.
- **Memory:** O(keepRecent + f × log_f(turns) + pinned).
- **LLM cost:** the real cost. Each turn is summarized once at level 0, and each summary is re-read once per level above it.

## Common mistakes

1. **Dropping turns before the summary succeeds,** so an LLM timeout deletes part of the conversation.
2. **Summarizing on every message** instead of when over budget, which multiplies LLM cost and latency.
3. **Summarizing the latest turns.** The model needs the last exchange word for word to answer well.
4. **No serialization,** so two concurrent requests summarize the same turns twice.
5. **Letting the summary list grow forever.** Without a roll-up, a long enough chat overflows the context with summaries.
6. **Trusting the summary with critical facts.** Names, numbers and constraints get paraphrased or dropped. Pin them.
7. **No cap on pinned facts,** so the "never lost" band slowly eats the whole context.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| keeps everything while under the limit | No pointless LLM calls. |
| summarizes all but keepRecent, exact input | The batch, format and level are right. |
| equal to the limit does not trigger | `>` versus `>=` boundary. |
| never summarizes the recent window | The last turns stay verbatim even if over budget. |
| keeps turns if the summarizer fails | No data loss on LLM errors. |
| validates options | Bad config fails early. |
| fanout merge and cascade | The hierarchy works like a counter and keeps order. |
| no fanout → no merging | The L1 behaviour is the default. |
| serializes concurrent adds | Second add waits for the first summary. |
| pinned turns lifted out, passed to calls | Critical facts survive and the LLM is told about them. |
| duplicates, unpin, token counting | Pinned list bookkeeping. |
| `maxPinnedTokens` and fallback | The cap is enforced in both paths. |
| all-pinned batch → no LLM call | No empty prompts. |

## How to test

```bash
cd practice/ai
npm test -- 093
npx vitest 093                  # watch mode
npx vitest run 093 -t "L2"      # one level
npm run test:solution -- 093
```

## Follow-up questions to expect

- **"How do you decide what gets pinned?"** Three common ways: the user says so ("remember that..."), a cheap classifier or extraction prompt tags turns with names, numbers, preferences and constraints, or the application pins structured data it already knows (user profile, order id). The extraction approach is what ChatGPT-style memory features do.
- **"Summarize or retrieve?"** Summaries keep the storyline and are cheap at read time. Retrieval (embedding old turns and fetching relevant ones) keeps exact wording and scales to very long histories. Many products do both: a running summary plus retrieval of specific old turns.
- **"Should summarization block the user's reply?"** Usually not. Reply with the current context, then summarize in the background before the next turn. The serialized queue already gives you the ordering for that.
- **"How would you test summary quality?"** Build a set of long conversations with questions whose answers sit in early turns. Run them through the memory, then ask the model the questions using only the compressed context. Track the answer accuracy as you change prompts, `keepRecent` and `fanout`.
- **"What about multiple servers?"** Store the memory per conversation in a database, use a per-conversation lock or a single-consumer queue, and version the record so a stale writer can't overwrite a newer summary (optimistic concurrency).
- **"Why not just use a model with a huge context window?"** Cost and latency grow with every token you send, on every turn. Models also use information in the middle of very long contexts less reliably. Compression is still worth it.
