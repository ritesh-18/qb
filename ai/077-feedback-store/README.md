# 077 · User Feedback Loop

**Topic:** feedback data, evals · **Why it matters:** thumbs up and down are the cheapest signal you get from real users. Used well, they show which prompt version is better and turn real failures into regression tests.

Build a feedback store that records votes, aggregates them by prompt version, and turns negative feedback into deduplicated eval cases. Time comes from an injected clock. Write your code in `src/index.ts`.

```bash
npm test -- 077
npm run test:solution -- 077
```

---

## L1 · Record thumbs up and down

```ts
const store = new FeedbackStore({ now: () => Date.now() });
store.registerResponse({ id: 'r1', promptVersion: 'v3', input: 'What is GST?', output: '...' });
store.record({ responseId: 'r1', userId: 'u42', rating: 'down', comment: 'wrong rate' });
store.counts('r1'); // { up: 0, down: 1 }
```

- `registerResponse({ id, promptVersion, input, output })` stores a model response. Registering the same id twice throws an `Error` containing `"already registered"`.
- `record({ responseId, userId, rating, comment? })` stores a vote with the time from `now()`.
  - `rating` must be `'up'` or `'down'`, otherwise `TypeError`.
  - An unregistered `responseId` throws an `Error` containing `"unknown response"`.
  - **One vote per user per response.** A new vote from the same user replaces their old one (rating, comment and time).
- `counts(responseId)` returns `{ up, down }`. An unknown id throws `"unknown response"`.

## L2 · Aggregate by prompt version

- `byPromptVersion({ since? })` returns one entry per prompt version that has at least one registered response, **sorted by version name**:
  `{ promptVersion, responses, up, down, approvalRate }`.
  - `responses` is the number of registered responses for that version (not affected by `since`).
  - `up` and `down` count current votes whose time is `>= since` (all votes when `since` is missing).
  - `approvalRate = up / (up + down)`, or `null` when there are no votes. A version with no votes isn't the same as a version with 0% approval.

## L3 · Eval cases from negative feedback, deduplicated

- `normalizeInput(s)`: lowercase, collapse all whitespace runs to one space, trim, remove trailing `?`, `.` and `!` characters, trim again. `'  What is   GST?? '` becomes `'what is gst'`.
- A response is **negative** when it has at least one down vote and more down votes than up votes.
- `evalCases()` groups the negative responses by `normalizeInput(input)`. Each group is one `EvalCase`:
  - `id`: `'case-'` + the first 12 hex characters of the SHA-256 of the normalized input. It's the same in any store, which lets you dedupe across runs.
  - `input`: the original input of the first registered response in the group.
  - `badOutputs`: the distinct outputs, in registration order.
  - `comments`: the distinct non-empty, trimmed comments from down votes, in order.
  - `promptVersions`: distinct versions, sorted.
  - `responseIds`: in registration order.
  - `downvotes`: total down votes in the group.
  - Cases are sorted by `downvotes` descending, then by `id`.
- `createEvalCases()` returns only cases whose id has **not** been returned by an earlier `createEvalCases()` call. More feedback on an existing question doesn't create a new case. It updates the counts you see in `evalCases()`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
