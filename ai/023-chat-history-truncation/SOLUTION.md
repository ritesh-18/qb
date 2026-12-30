# 023 · Chat Memory Buffer: Solution and analysis

## Why interviewers ask this

- **LLMs are stateless.** The model remembers nothing between calls. A "conversation" is the app re-sending the history every turn. Once the history is longer than the context window, or simply too expensive, you have to decide what to drop. Every chat product, from ChatGPT to a support bot, has this code somewhere. LangChain's `ConversationBufferWindowMemory`, `ConversationTokenBufferMemory` and `ConversationSummaryBufferMemory` are exactly these three levels.
- **The bugs are subtle and visible to users.** Drop the system prompt and the bot forgets its rules, which is also a safety problem. Drop a question but keep its answer and the model gets confused. Summarize the same messages twice and you pay twice and the summary drifts.
- **L3 tests async thinking:** idempotency, concurrent callers and failure handling, all around an LLM call.

**What they expect from a 2-year AI engineer:** the window logic without off-by-one errors, the rule that system messages are pinned, a clear reason for "stop at the first one that doesn't fit", and an L3 that never loses or double-counts messages, including when two requests arrive at once or the summarizer fails.

## The key idea

Think of the history as three zones:

```
[ system messages ]  [ old ........... | recent window ]
   always kept         summarize or drop   newest that fit, no gaps
```

Compute the recent window by walking **backwards** from the newest message and adding costs until the next one doesn't fit. Everything older than that point is "dropped". At L2 dropped messages are simply not sent. At L3 they are folded into a running summary and then deleted.

```
budget for messages = 20, each message costs 9
m1 m2 m3 m4
         ^^ ^^   m4 (9) fits, m3 (9) fits, m2 does not -> window = [m3, m4]
^^ ^^            dropped -> summarize([m1, m2]) -> "m1+m2"
result: [ summary("m1+m2"), m3, m4 ]
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Last N messages | A plain array, trimmed on `add`. Return copies. |
| L2 | Token budget | Store everything; compute the window on read. Pin system messages. Stop at the first misfit. |
| L3 | Summary buffer | Summarize only what falls out; commit after success; one in-flight summarization shared by callers. |

**Why count tokens instead of messages (L1 → L2).** Messages vary from "ok" to a pasted 5,000-word document. A limit of 20 messages can still overflow the context window. Token budgets match the real limit.

**Why stop at the first misfit.** Skipping a long message and keeping an older short one creates a gap: an answer whose question is missing, or a "yes" with no context. The model then reasons over a conversation that never happened. A continuous recent window is the safe default. (Compare with question 022, where examples are independent and skipping is the right call.)

**Why system messages are pinned.** They hold the instructions, persona and safety rules. Losing them partway through a long chat is a classic jailbreak path: the user just talks until the rules fall out of the window.

**Why the summary is committed only after success (L3).** If you delete the dropped messages first and the LLM call fails, they are gone forever. Commit after the `await`, so a failure leaves memory exactly as it was and the next call retries.

**Why share the in-flight promise (L3).** Two requests for the same conversation can arrive at the same time (a retry, two browser tabs). Without coordination both would summarize the same messages, you pay twice, and the second result may overwrite the first. Storing the running promise and making other callers wait on it is the simplest fix inside one process.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The shared window logic:

```ts
function splitWindow(all: Message[], budget: number, cost: (m: Message) => number) {
  const system = all.filter((m) => m.role === 'system');
  const rest = all.filter((m) => m.role !== 'system');
  let left = budget - system.reduce((s, m) => s + cost(m), 0);
  let start = rest.length;
  while (start > 0 && cost(rest[start - 1]!) <= left) {
    left -= cost(rest[start - 1]!);
    start--;
  }
  return { system, dropped: rest.slice(0, start), kept: rest.slice(start), left };
}
```

The L3 summary step:

```ts
async getMessages(): Promise<Message[]> {
  while (this.inFlight) await this.inFlight;          // wait for anyone already summarizing
  const { system, dropped, kept } = splitWindow(this.pending, budget, cost);
  if (dropped.length > 0) {
    this.inFlight = (async () => {
      this.calls++;
      const next = await this.opts.summarize({ previousSummary: this.summary, messages: dropped });
      this.summary = next;                              // commit only after success
      const droppedSet = new Set(dropped);
      this.pending = this.pending.filter((m) => !droppedSet.has(m));
    })();
    try { await this.inFlight; } finally { this.inFlight = null; }
    return this.getMessages();                          // recompute with the new state
  }
  // system messages, then the summary message, then the window
}
```

The `inFlight` assignment happens synchronously, before the first `await` inside the method, so a second caller that starts in the same tick already sees it.

## Complexity

With `n` stored messages:

- **L1 add:** O(1) amortized (O(n) worst case for `splice`; a ring buffer makes it O(1)). **getMessages:** O(n) copy.
- **L2 getMessages:** O(n) plus one `countTokens` per message. In production, cache the token count per message (question 001), because the same history is recounted every turn.
- **L3 getMessages:** O(n) plus at most one LLM call per overflow. Memory stays bounded: only the window plus one summary string.

## Common mistakes

1. Treating the system prompt like any other message and letting it fall out of the window.
2. Skipping a long message and keeping older ones, which leaves a gap in the conversation.
3. Deleting messages before the summarizer succeeds, so an LLM outage permanently loses history.
4. Re-summarizing the whole history every turn. It's slow, it costs more each turn, and details drift with every rewrite.
5. Not handling concurrent calls, so the same messages are summarized twice.
6. Returning the internal array, so a caller's `push` corrupts memory.
7. Forgetting that the summary itself uses tokens. Without a reserve the total goes over budget.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| L1 keeps / drops oldest / copy / clear / bad limit | The basic window and defensive copying. |
| cost = tokens + 4 | The overhead rule is applied. |
| keeps newest that fit, system first | Core L2 behaviour and the exact budget boundary (21 of 21). |
| system message added later still comes first | System messages are pinned wherever they appear. |
| stops at the first misfit | No gaps, even when an older message would fit. |
| system or latest cannot fit | Impossible budgets fail loudly instead of sending a broken prompt. |
| summarizes only the overflow | Exact arguments to the LLM and exact output shape. |
| no LLM call when nothing overflows | No wasted calls. |
| idempotent | Each message is summarized at most once. |
| folds into previous summary | The running summary is passed back in. |
| concurrent calls share one summarization | The in-flight promise is shared. |
| LLM failure loses nothing | Commit after success; retry works. |
| reserve that leaves no room | Validation. |

## How to test

```bash
cd practice/ai
npm test -- 023
npx vitest 023                  # watch mode
npx vitest run 023 -t "L3"      # one level
npm run test:solution -- 023
```

## Follow-up questions to expect

- **"Where does memory live when you have many servers?"** In a store keyed by conversation id (Postgres, Redis, DynamoDB). The in-process promise no longer protects you, so use a per-conversation lock or an optimistic version number: read version 7, write the new summary only if it's still version 7.
- **"Summaries lose details. What else can you do?"** Keep the full history in a database and retrieve relevant old messages by embedding similarity (retrieval-augmented memory). Or extract durable facts ("user's name is Asha", "prefers Python") into a structured profile that is always included.
- **"Should summarization block the user's request?"** Often no. Run it in the background after you reply, and use the plain L2 window for the current turn. That keeps latency low.
- **"How do you test summary quality?"** Build conversations where an early fact matters later ("my order id is 123 ... what was my order id?") and check that the bot still answers correctly after summarization. Run this as a regression evaluation when you change the summary prompt.
- **"What about tool calls and tool results in the history?"** Keep a tool call and its result together. Dropping one without the other makes most provider APIs reject the request, so treat the pair as one unit when you cut the window.
