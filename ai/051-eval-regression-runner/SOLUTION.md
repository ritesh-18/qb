# 051 · Eval Regression Runner: Solution and analysis

## Why interviewers ask this

- **"How do you know your change didn't break anything?" is the most common AI engineering question.** Traditional code has unit tests. LLM features have eval suites: a fixed set of inputs with checks, run on every prompt or model change. Tools like promptfoo, OpenAI Evals, Braintrust and LangSmith are built around this loop, and many teams start with a script much like this one in CI.
- **LLM outputs are non-deterministic.** Even at temperature 0, outputs can vary between calls. A case that passes 2 times out of 3 will randomly fail CI and train the team to ignore red builds. Detecting and quarantining flaky cases is the difference between a useful gate and noise.
- **It's a practical design exercise:** checks as data, error isolation, set comparisons, a configurable gate and readable output for humans.

**What's expected from a 2-year AI engineer:** deterministic, isolated case execution; a baseline comparison that names *which* cases regressed, not only the pass rate; an explicit gate policy; and a sensible approach to flakiness.

## The key idea

Compare **per case**, not just in aggregate.

```
baseline:  a ✓   b ✗   c ✓   gone ✓
current:   a ✗   b ✓   c ✓   fresh ✗
           │     │                 │
     regression  fix            new case
pass rate: 75% → 50%
```

A pass rate can stay flat while important cases break and unimportant ones get fixed. Listing regressions by id is what makes the report actionable.

Flakiness is found by repetition:

```
run 1   run 2   run 3
  ✓       ✗       ✓     → passed 2/3 → flaky
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Run cases and checks | Checks are data with exact messages; one throwing case doesn't stop the suite. |
| L2 | Baseline comparison | Per-id set diff; gate on regression count **and** pass-rate drop. |
| L3 | Flaky detection, report | Repeat runs; known-flaky regressions reported but don't block; markdown for PR comments. |

**Checks as data.** A `Check` is a plain object, so suites can live in JSON or YAML files that non-engineers edit. Deterministic checks (contains, regex, JSON validity, length) are cheap and reliable. Fuzzier qualities like tone or helpfulness use an LLM judge (question 050) as another check type.

**Error isolation.** A timeout on one case should fail that case, not crash the run and lose every other result. The error goes into the result so the report shows it.

**Two gate rules.** "Zero regressions" catches a specific case breaking, even if the pass rate goes up. "Pass rate drop at most 5 points" catches new failing cases and general decline. Each rule catches something the other misses, and both are configurable because teams pick their own tolerance.

**What to do with flaky cases.** Options, from cheapest: run the suite N times and require a majority; quarantine known-flaky cases (report them, don't block on them) and fix them later; make the check less brittle (regex instead of exact match); or lower the temperature. Quarantine without a plan to fix tends to become permanent, so the report keeps them visible.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core pieces:

```ts
for (const c of cases) {
  try {
    const output = await system(c.input);
    const failures = c.checks.map((ch) => runCheck(ch, output)).filter((f): f is string => f !== null);
    results.push({ id: c.id, passed: failures.length === 0, output, failures });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    results.push({ id: c.id, passed: false, output: '', failures: [`system error: ${msg}`], error: msg });
  }
}
```

```ts
for (const r of current.results) {
  seen.add(r.id);
  if (!(r.id in baseline)) { newCases.push(r.id); continue; }
  const before = baseline[r.id]!;
  if (before && !r.passed) (flaky.has(r.id) ? flakyRegressions : regressions).push(r.id);
  if (!before && r.passed) fixes.push(r.id);
}
const ok =
  regressions.length <= (opts.maxRegressions ?? 0) &&
  -passRateDelta <= (opts.maxPassRateDrop ?? 0.05) + 1e-9;
```

```ts
const p = passes.get(c.id)!;
return { id: c.id, passes: p, runs, status: p === runs ? 'pass' : p === 0 ? 'fail' : 'flaky' };
```

## Complexity

- `runSuite`: one system call per case plus O(total output length × checks). The system calls dominate.
- `compareToBaseline`: O(n) with hash lookups.
- `runRepeated`: `runs × cases` system calls. This is the expensive part, so in practice you repeat only the cases that failed or changed.
- `renderMarkdownReport`: O(n).

## Common mistakes

1. Stopping the whole suite at the first thrown error.
2. Gating only on the overall pass rate, which hides individual regressions behind unrelated fixes.
3. Matching results to the baseline by position instead of by id, so adding a case in the middle shifts every comparison.
4. Ignoring removed cases. A suite that "improves" because failing cases were deleted should be visible in the report.
5. Running cases in parallel without limits against a rate-limited API, which turns 429 errors into fake regressions.
6. Retrying a failing case until it passes and calling it green, which hides real flakiness instead of measuring it.
7. Writing a report only machines can read. The point is a PR comment a reviewer understands in ten seconds.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| runCheck messages for every check type | Exact, predictable failure messages. |
| runSuite collects all failures and pass rate | Every check runs; aggregation is right. |
| throwing system fails one case | Error isolation. |
| duplicate ids; empty suite | Input validation and the zero case. |
| toBaseline | Baselines can be stored and reloaded. |
| regressions, fixes, new, removed, rates | The per-id diff. |
| regression fails gate even when pass rate rises | Both gate rules matter. |
| pass-rate threshold boundary | Default 5 points and a custom value. |
| identical results are ok | No false alarms. |
| runRepeated pass/flaky/fail | Flaky detection with a deterministic fake. |
| single run never flaky; invalid runs | Edge cases. |
| flaky regressions don't block | Quarantine works. |
| full markdown report; clean report | Output format for humans, sections omitted when not relevant. |

## How to test

```bash
cd practice/ai
npm test -- 051
npx vitest 051                  # watch mode
npx vitest run 051 -t "L2"      # one level
npm run test:solution -- 051
```

## Follow-up questions to expect

- **"Where does the baseline come from?"** The last run on the main branch, stored as an artifact (a JSON file in CI storage or a database row keyed by commit). PR runs compare against it, and merging to main updates it.
- **"How do you keep the suite fast and cheap?"** Run a small smoke set on every PR and the full suite nightly. Cache system outputs keyed by (prompt version, model, input) so unchanged cases don't call the model again. Run cases concurrently with a limit that respects rate limits.
- **"How do you grow the eval set?"** Turn every production bug or bad user rating into a case. Add cases for each new feature, tag them by category, and review the set regularly so it reflects real traffic.
- **"Pass/fail is too coarse for some tasks. What then?"** Store scores (from metrics or a judge) per case and compare score distributions with a paired test, while keeping pass/fail checks for hard requirements such as valid JSON or no leaked secrets.
- **"How many repeats do you need to call a case flaky?"** Three runs catch cases that fail often. Rare flakiness (1 in 20) needs many runs, which is expensive, so track pass history across CI runs over time and flag cases whose results flip between runs.
