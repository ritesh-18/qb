# 077 · User Feedback Loop: Solution and analysis

## Why interviewers ask this

- **It's the "data flywheel" every LLM product talks about.** ChatGPT, Claude, Gemini and most copilots have thumbs up and down buttons. The point isn't the buttons. It's what happens next: comparing prompt versions, finding failure patterns, and adding real failures to the eval set so they never come back.
- **It's a data modelling exercise disguised as a feature.** What's the unit of a vote? What happens when a user changes their mind? How do you avoid 40 copies of the same question in your eval set?
- **It connects online and offline evaluation.** Feedback feeds A/B analysis (question 076) and regression eval suites (question 051).

**What they expect from a 2-year AI engineer:** a clean vote model with one vote per user per response (L1), honest aggregation by prompt version, including "no data" versus "0%" (L2), and a dedupe strategy for turning feedback into eval cases, with awareness of its limits (L3).

## The key idea

Store the **latest vote per (response, user)**, and link every response to the **prompt version** that produced it. Everything else is a query.

```
response r1 (v3, "What is GST?")      votes: u1 ▼ "wrong rate", u2 ▼
response r7 (v2, "what is  gst")      votes: u5 ▼
response r9 (v3, "Store hours?")      votes: u1 ▲

negative responses → group by normalizeInput(input)
"what is gst" → case-1a2b3c… { downvotes: 3, badOutputs: [...], promptVersions: [v2, v3] }
```

Grouping by a normalised key is the simplest dedupe. Its stable hash id lets a scheduled job run `createEvalCases()` every night and only add what's new.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Votes | Map `responseId → userId → vote`. A changed vote replaces the old one and takes the new time. |
| L2 | By prompt version | Group responses by version, sum votes, `approvalRate = null` when there are no votes. Time filter on vote time. |
| L3 | Eval cases | Net-negative responses, grouped by normalised input, stable SHA-256 id, "new since last call" tracking. |

### One vote per user per response
Without it, one annoyed user clicking down ten times outweighs nine happy users. Replacing the vote (rather than ignoring the second click) respects a user who genuinely changed their mind, for example after reading the answer more carefully.

### `null` instead of 0 approval
A version nobody has rated isn't a bad version. Returning 0 would make a brand new prompt look like a disaster on the dashboard. `null` forces the UI to show "no data".

### Why "net negative" and not "any down vote"
Any popular answer will get a few down votes. Requiring more downs than ups keeps the eval set focused on answers that most raters disliked. It's a simple rule. Real teams often add human triage before a case enters the eval set.

### Limits of normalised-string dedupe
`'What is GST?'` and `'what is gst'` merge. `'Explain GST'` doesn't. The next step is semantic dedupe: embed the inputs and merge cases whose cosine similarity is above a threshold (questions 008 and 042). That catches paraphrases but can also merge questions that look alike and mean different things, so it needs a careful threshold and spot checks.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The key parts:

```ts
record(f: FeedbackInput): void {
  if (f.rating !== 'up' && f.rating !== 'down') throw new TypeError(`bad rating ${String(f.rating)}`);
  const byUser = this.votes.get(f.responseId);
  if (!byUser) throw new Error(`unknown response ${f.responseId}`);
  byUser.set(f.userId, { rating: f.rating, comment: f.comment, at: this.opts.now() });
}

evalCases(): EvalCase[] {
  const groups = new Map<string, EvalCase>();
  for (const r of this.responses.values()) {
    const { up, down } = this.tally(this.votes.get(r.id)!.values());
    if (down === 0 || down <= up) continue;
    const key = normalizeInput(r.input);
    let c = groups.get(key);
    if (!c) {
      c = { id: 'case-' + createHash('sha256').update(key).digest('hex').slice(0, 12), input: r.input, ... };
      groups.set(key, c);
    }
    c.downvotes += down;
    // add output, version, response id and comments without duplicates
  }
  return [...groups.values()].sort((a, b) => b.downvotes - a.downvotes || (a.id < b.id ? -1 : 1));
}

createEvalCases(): EvalCase[] {
  const fresh = this.evalCases().filter((c) => !this.emitted.has(c.id));
  for (const c of fresh) this.emitted.add(c.id);
  return fresh;
}
```

The id comes from the normalised input, not from a counter. Two stores (or two runs of a batch job) produce the same id for the same question, which makes the export idempotent.

## Complexity

With R responses and V votes:

- `registerResponse`, `record`: O(1) average.
- `counts`: O(votes on that response).
- `byPromptVersion`: O(R + V) plus sorting the versions.
- `evalCases`, `createEvalCases`: O(R + V) plus O(length) per normalisation and hash. The `includes` checks are O(group size), fine for small groups. Use sets for large ones.
- Memory: O(R + V).

## Common mistakes

1. **Counting every click.** Repeated clicks and vote changes inflate counts.
2. **Storing feedback without the prompt version** (and model, and retrieval config). Then you can't tell which change caused a drop.
3. **Reporting 0% approval for versions with no votes.**
4. **Filtering by response time instead of vote time** for "feedback this week". Votes often arrive long after the response.
5. **Exact-string dedupe.** A trailing `?` or a double space creates duplicate eval cases.
6. **Random or counter ids for eval cases.** Re-running the export creates duplicates.
7. **Putting raw user inputs into a shared eval set without review.** They can contain personal data. Redact or review before they enter a dataset many people can read.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| counts per response | Basic tallying. |
| changing a vote replaces it | One vote per user per response. |
| unknown response, duplicate, bad rating | Input validation. |
| by version, sorted, `null` approval | Correct grouping and honest "no data". |
| `since` filters by vote time | Time windows use when the vote was cast. |
| changed vote takes the new time | A replaced vote is a fresh event. |
| normalizeInput | The dedupe key rules. |
| only net-negative responses | Mixed and positive answers are skipped. |
| dedupe across responses and versions | Merged outputs, comments, versions and counts. Blank comments ignored. |
| only new cases from createEvalCases | Idempotent scheduled export. |
| stable ids across stores | Hash-based ids. |

## How to test

```bash
cd practice/ai
npm test -- 077
npx vitest 077                  # watch mode
npx vitest run 077 -t "L2"      # one level
npm run test:solution -- 077
```

## Follow-up questions to expect

- **"Only a small share of users click thumbs. Is the data biased?"** Yes. People who vote are often the very happy or very annoyed. Use it to find failures and compare versions under the same bias, not as an absolute quality score. Add implicit signals: regenerate clicks, copy events, follow-up questions like "that's wrong".
- **"How do you get a 'correct' answer for the eval case?"** The feedback tells you the answer was bad, not what's right. A human (or a stronger model checked by a human) writes the expected answer or grading criteria before the case joins the regression suite.
- **"How would you store this at scale?"** An append-only events table (response_id, user_id, rating, comment, timestamp) in a warehouse, a view that keeps the latest vote per (response, user), and scheduled jobs for the aggregates and case export.
- **"Can users game it?"** A coordinated group can down-vote correct answers. Rate-limit votes, weight by account age or reputation, and never auto-train on raw feedback without review.
- **"How does this feed back into the product?"** Negative cases go into the eval suite. Each new prompt version must pass them before rollout, then goes through an A/B test (question 076) measured partly by this same feedback.
