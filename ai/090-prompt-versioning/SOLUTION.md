# 090 · Prompt Registry with Versions: Solution and analysis

## Why interviewers ask this

- **Prompts are production config that changes behaviour.** A one-word change ("brief" to "detailed") can double token cost or break a JSON parser downstream. Teams that keep prompts as string literals scattered through the code can't answer "what was live last Tuesday?" or "roll back now".
- **It's the core of LLMOps tools.** LangSmith, Langfuse, PromptLayer, Humanloop and similar tools all provide versioned prompts, environment labels, diffs and per-version metrics. Interviewers want to know you understand what those tools do and could build the core yourself.
- **It's a clean LLD exercise:** immutable versions, mutable pointers (labels), a history stack, an LCS diff, and aggregation.

**What they expect from a 2-year AI engineer:** immutable numbered versions with safe rendering (L1), labels that decouple "what's deployed" from "what's newest", plus a readable diff (L2), and fast rollback with metrics per version so decisions are based on data (L3).

## The key idea

**Versions are immutable. Labels are movable pointers.** This is the same model as git commits and branches, or Docker image digests and tags.

```
versions:   v1 ── v2 ── v3 ── v4        (never change)
                   ▲           ▲
labels:          prod       staging     (move; each keeps a history stack)

setLabel(prod, 3)   → prod: 3, history(prod) = [2]
rollback(prod)      → prod: 2, history(prod) = []
```

Deploying is moving a label. Rolling back is moving it back. Neither touches the prompt text, so both are instant and safe.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Versions, latest, render | Immutable versions; skip no-op re-registers; one-pass render; return copies. |
| L2 | Labels and diff | Labels are pointers that new versions don't move. LCS line diff with `-` before `+`. |
| L3 | Rollback and stats | A history stack per label. Rollback doesn't push, so repeated rollbacks walk back. Per-version counters. |

### Why skip identical re-registers
Many teams register prompts on every deploy or app start. Without this check, every restart creates a "new" version and the history fills with noise. Only compare with the latest: re-registering an old template after a different one is a real change ("we went back to the old wording") and deserves a version.

### Why render in one pass
If you replace variables one at a time, a user-supplied value like `{{system_override}}` could be expanded by a later replacement. One `replace` with a callback inserts each value exactly once and never re-reads it. It's a small form of template-injection protection.

### Why labels don't follow `latest`
If `prod` meant "latest", every registration would deploy straight to production. Separating them lets you register v4, test it under `staging`, compare stats, and only then move `prod`.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
render(name: string, vars: Record<string, string | number>, ref: VersionRef = 'latest'): string {
  const v = this.resolve(name, ref);
  const missing = v.variables.filter((x) => !(x in vars));
  if (missing.length) throw new Error(`missing variable: ${missing.join(', ')}`);
  return v.template.replace(VAR_RE, (_m, key: string) => String(vars[key]));
}

setLabel(name: string, label: string, version: number): void {
  // ...validate...
  const prev = entry.labels.get(label);
  if (prev === version) return;
  if (prev !== undefined) entry.history.get(label)?.push(prev) /* or create */;
  entry.labels.set(label, version);
}

rollback(name: string, label: string): PromptVersion {
  const prev = entry.history.get(label)?.pop();
  if (prev === undefined) throw new Error(`label ${label} has no previous version to roll back to`);
  entry.labels.set(label, prev); // not pushed: a second rollback goes further back
  return this.copy(entry.versions[prev - 1]!);
}
```

The diff fills a table `dp[i][j]` with the length of the longest common subsequence of the remaining lines, then walks from the top-left: equal lines are kept, otherwise it moves in the direction that keeps the longer common subsequence.

## Complexity

With `V` versions of a prompt and templates of `a` and `b` lines:

- `register`: O(template length) for variable extraction. `get`, `setLabel`, `rollback`, `recordUsage`: O(1).
- `render`: O(template length).
- `diff`: O(a × b) time and space. Fine for prompts (tens or hundreds of lines). Myers' algorithm, used by git, is faster for large files.
- `stats`: O(V).

## Common mistakes

1. Editing a version in place instead of creating a new one, which destroys the audit trail.
2. Making `prod` mean "latest", so every registration is a deployment.
3. Replacing variables one by one, so values containing `{{...}}` get expanded.
4. Rendering with missing variables as empty strings or `"undefined"`. The prompt then silently says "Summarise undefined". Fail loudly.
5. Rollback that pushes onto history, so two rollbacks flip between the same two versions.
6. Returning internal objects, so a caller's `push` changes the registry.
7. Comparing versions by gut feeling instead of recorded success rate, latency and token cost.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| numbered versions, variables, latest, list | Core registry behaviour and variable extraction. |
| identical re-register is a no-op; older template is new | The exact deduplication rule. |
| one-pass render, extras ignored | Safe rendering. |
| missing variable message | Loud failure with the names. |
| NotFoundError and empty inputs | Clear errors. |
| copies | Internal state is protected. |
| labels resolve; new versions don't move them | Pointers are separate from `latest`. |
| bad labels, unknown version or label | Validation. |
| diff with change and addition | LCS diff and `-` before `+` ordering. |
| diff with labels, same version | Refs work and identity gives all `' '`. |
| rollback twice, then error | History stack semantics. |
| same-version setLabel adds no history | No fake history entries. |
| unknown label rollback | Error type. |
| stats per version, zero calls | Correct aggregation. |
| recordUsage validation | Bad data doesn't poison the stats. |

## How to test

```bash
cd practice/ai
npm test -- 090
npx vitest 090                  # watch mode
npx vitest run 090 -t "L2"      # one level
npm run test:solution -- 090
```

## Follow-up questions to expect

- **"Should prompts live in git or in a registry?"** Both are valid. Git gives review and history for free and keeps prompts next to the code that uses them. A registry lets non-engineers edit prompts and lets you change prompts without a deploy. Many teams store prompts in git and sync them to a registry in CI, so labels and metrics still live in one place.
- **"How do you roll out a new prompt safely?"** Run the evaluation set against the new version first. Then send a small percentage of traffic to it (a `canary` label), compare success rate, latency, cost and user feedback per version, and move `prod` only if it's at least as good.
- **"What about the model version?"** A prompt is only meaningful together with a model and its settings (temperature, max tokens, tools). Version them together as one "prompt config", or record the model in the version metadata and in usage stats.
- **"How does the app get the prompt at runtime?"** Fetch by label at startup or with a short cache (for example 60 seconds), with a fallback to a bundled copy if the registry is down. Log the resolved version number with every request, so you can join traces to versions.
- **"How do you keep stats fair between versions?"** Compare over the same time window and traffic mix. A version that only ran at night or only for one customer isn't comparable. Proper A/B testing assigns users randomly and checks that the difference is larger than random noise.
