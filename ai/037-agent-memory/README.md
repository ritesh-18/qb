# 037 · Long-term agent memory

**Topic:** agents, embeddings, memory · **Why it matters:** assistants like ChatGPT's memory feature have to remember facts about a user across sessions, find the relevant ones, keep them up to date, and forget them on request, without leaking personal data.

Build a small long-term memory store for an agent. Facts are embedded with an **injected** embedder, so there is no real model in this question. Write your code in `src/index.ts`.

```bash
npm test -- 037
npm run test:solution -- 037
```

---

## L1 · Store facts and recall the top k

```ts
const memory = new AgentMemory({ embed, now: () => Date.now() });
await memory.remember('User has a dog');      // { id: 'm1', merged: false }
await memory.remember('User likes python');   // { id: 'm2', merged: false }
await memory.recall('tell me about the dog', 1);
// [{ id: 'm1', text: 'User has a dog', score: 1 }]
```

- `cosine(a, b)`: cosine similarity. If either vector is all zeros, return `0`. If the lengths differ, throw a `RangeError`.
- `new AgentMemory({ embed, now? })`. `embed: (text) => Promise<number[]>`. `now` defaults to `Date.now`.
- `remember(text)` embeds the text and stores it with id `m1`, `m2`, ... in order. Returns `{ id, merged: false }`. Text that is empty or only whitespace rejects with a `TypeError`.
- `recall(query, k)` embeds the query and returns up to `k` results `{ id, text, score }`, highest score first. **Equal scores keep insertion order.** If `k <= 0` or the store is empty, return `[]`.
- `get(id)` returns `{ id, text, createdAt, updatedAt, expiresAt? }` or `undefined`. `size()` returns the number of stored facts.

## L2 · Merge near-duplicates and decay old facts

- Option `dedupeThreshold` (default `0.9`). In `remember`, find the most similar stored fact. If its similarity is **≥ threshold**, update that fact instead of adding a new one: the **new text and new vector replace the old ones**, `updatedAt` becomes `now()`, `createdAt` stays the same, and the return value is `{ id: existingId, merged: true }`.
- Option `halfLifeMs`. If set, each recall score is `cosine × 0.5 ^ ((now − updatedAt) / halfLifeMs)`. If it isn't set, the score is the plain cosine.

## L3 · Forget, expire and keep PII out

- `forget(id)` deletes a fact and returns `true`, or `false` if it didn't exist.
- `remember(text, { ttlMs })` sets `expiresAt = now + ttlMs`. A fact is expired when `now() >= expiresAt`. Expired facts are invisible right away to `recall`, `get`, `size` and the dedupe check in `remember`. `sweep()` deletes them for real and returns how many it removed.
- `redactPII(text)` replaces email addresses with `[EMAIL]` and phone numbers (10 or more digits, optionally starting with `+`, with single spaces or dashes between digits) with `[PHONE]`. Short numbers like ages stay.
- `remember` and `recall` redact the text **before calling the embedder**, and only the redacted text is stored. Option `redact` replaces the default redactor.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
