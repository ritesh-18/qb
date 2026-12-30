# 090 · Prompt Registry with Versions

**Topic:** prompt management / LLMOps · **Why it matters:** prompts change behaviour as much as code does. Teams need to know which prompt is live, what changed, how to roll back in seconds, and whether the new version is actually better.

Build an in-memory prompt registry: numbered versions, labels like `prod` and `staging`, line diffs, rollback, and per-version usage stats. The clock is injected. Write your code in `src/index.ts`.

```bash
npm test -- 090
npm run test:solution -- 090
```

---

## L1 · Store versions, get the latest, render

```ts
const reg = new PromptRegistry({ now: Date.now });
reg.register('summarise', 'Summarise {{doc}} in {{words}} words.');   // version 1
reg.register('summarise', 'Summarise {{doc}} briefly.');               // version 2
reg.get('summarise').version;                                           // 2
reg.render('summarise', { doc: 'the report' });                         // 'Summarise the report briefly.'
```

- `register(name, template, note?)` returns the new `PromptVersion`: `{ name, version, template, variables, createdAt: now(), note? }`.
  - Versions start at 1 and go up by 1 per prompt name.
  - If `template` is **identical to the latest** version's template, don't create a version: return the latest one. (Matching an *older* version still creates a new one.)
  - `variables`: the names inside `{{ name }}` (spaces inside the braces allowed, names are `\w+`), unique, in order of first appearance.
  - An empty or whitespace-only name throws an `Error` mentioning `"name"`. An empty template throws one mentioning `"template"`.
  - Leave out the `note` key when no note is given.
- `get(name, ref = 'latest')` where `ref` is a version number or `'latest'`. `list(name)` returns all versions in order.
- Unknown prompt names, versions (and labels, at L2) throw `NotFoundError`.
- `render(name, vars, ref = 'latest')` replaces each `{{ var }}` with `String(vars[var])` in **one pass**, so a value that contains `{{x}}` is left as it is. Extra vars are ignored. If any variable is missing, throw an `Error` with message `missing variable: a, b` (the missing names, in order).
- Everything returned is a copy: changing it doesn't change the registry.

## L2 · Labels (prod / staging) and diffs

- `setLabel(name, label, version)` points a label at a version. Labels match `^[a-z][a-z0-9-]*$` and can't be `'latest'`, otherwise throw an `Error` mentioning `"label"`. An unknown version throws `NotFoundError`.
- Labels can be used anywhere a `ref` is accepted: `get('p', 'prod')`, `render('p', vars, 'staging')`. Registering a new version **does not** move labels.
- `labels(name)` returns `{ label: version }`.
- `diff(name, from, to)` compares the two templates line by line (split on `\n`) using a longest-common-subsequence diff, and returns `{ op, line }[]` with `op` `' '` (kept), `'-'` (only in `from`) or `'+'` (only in `to`). When both a removal and an addition are possible at the same point, output the `'-'` first.

## L3 · Rollback and usage stats per version

- Each label keeps a history. When `setLabel` moves a label from version A to a different version B, push A onto the label's history. Setting a label to the version it already has does nothing.
- `rollback(name, label)` pops the history and points the label back at that version, then returns it. Rolling back again goes one more step back. Unknown label → `NotFoundError`. Empty history → `Error` with a message containing `"no previous"`.
- `recordUsage(name, version, { latencyMs, tokens, success })` records one call. Unknown version → `NotFoundError`. A negative `latencyMs` or `tokens` → `RangeError`.
- `stats(name)` returns one entry per version, in version order: `{ version, calls, successRate, avgLatencyMs, avgTokens }`. A version with no calls has all zeros.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
