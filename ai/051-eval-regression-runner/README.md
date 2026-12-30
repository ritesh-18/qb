# 051 · Eval Regression Runner

**Topic:** regression testing for LLM systems · **Why it matters:** a one-word prompt edit or a model upgrade can fix ten cases and quietly break five others. An eval suite that runs in CI, compares against the last good run and handles flaky (non-deterministic) cases is how teams ship LLM changes without fear.

Build a small eval runner: run cases with simple checks, compare against a baseline and gate on regressions, then detect flaky cases and write a markdown report. Write your code in `src/index.ts`. The system under test is an injected async function: `type System = (input: string) => Promise<string>`.

```bash
npm test -- 051
npm run test:solution -- 051
```

---

## L1 · Run test cases with pass/fail checks

```ts
const cases = [{ id: 'capital', input: 'capital of France?', checks: [{ type: 'contains', value: 'Paris' }] }];
const result = await runSuite(system, cases);
// { results: [{ id: 'capital', passed: true, output: 'It is Paris.', failures: [] }], passed: 1, failed: 0, passRate: 1 }
```

- `runCheck(check, output)` returns `null` on pass, or this exact failure message:

  | check | passes when | message |
  | --- | --- | --- |
  | `{ type: 'contains', value }` | output includes `value` (case-sensitive) | `missing "VALUE"` |
  | `{ type: 'notContains', value }` | output doesn't include `value` | `should not contain "VALUE"` |
  | `{ type: 'equals', value }` | trimmed output === trimmed value | `expected "VALUE"` |
  | `{ type: 'regex', pattern, flags? }` | `new RegExp(pattern, flags).test(output)` | `does not match /PATTERN/FLAGS` (empty if no flags) |
  | `{ type: 'maxLength', value }` | `output.length <= value` | `longer than VALUE chars` |
  | `{ type: 'json' }` | `JSON.parse(output)` succeeds | `not valid JSON` |

- `runSuite(system, cases)` runs cases **one at a time, in order**. A case passes when every check passes; `failures` lists the messages of all failing checks, in check order.
- If `system` throws for a case, that case gets `{ passed: false, output: '', failures: ['system error: MESSAGE'], error: 'MESSAGE' }` and the suite continues. The `error` field is present only in this situation.
- Duplicate case ids reject with an `Error` whose message contains `"duplicate"`. `passRate = passed / total`, or `0` for an empty suite.

## L2 · Compare to a baseline and flag regressions

- `toBaseline(result)` returns `{ [id]: passed }`.
- `compareToBaseline(baseline, current, opts?)` returns `{ regressions, flakyRegressions, fixes, newCases, removedCases, baselinePassRate, currentPassRate, passRateDelta, ok }`:
  - `regressions`: ids that passed in the baseline and fail now. `fixes`: failed before, pass now. `newCases`: in `current` but not in the baseline. These follow the order of `current.results`. `removedCases`: in the baseline but not in `current`, in the baseline's key order;
  - `baselinePassRate`: share of `true` values in the baseline (0 if empty); `currentPassRate = current.passRate`; `passRateDelta = current - baseline`;
  - `ok` is true when `regressions.length <= maxRegressions` (default `0`) **and** the drop `-passRateDelta <= maxPassRateDrop` (default `0.05`, allow for float rounding).
- Without the L3 `flaky` option, `flakyRegressions` is `[]`.

## L3 · Flaky detection and a markdown report

- `runRepeated(system, cases, runs)` runs the whole suite `runs` times (one run after another) and returns `{ runs, cases: [{ id, passes, runs, status }], flaky }`. `status` is `'pass'` if it passed every run, `'fail'` if none, `'flaky'` otherwise. `flaky` lists the flaky ids in case order. `runs` must be an integer `>= 1`, or reject with a `RangeError`.
- `compareToBaseline` option `flaky: string[]`: a regression whose id is in this list goes to `flakyRegressions` instead of `regressions`, so it doesn't fail the gate (the pass-rate rule still applies).
- `renderMarkdownReport({ current, comparison?, repeated? })` returns lines joined by `\n`, ending with a newline, in this order:
  1. `# Eval report`, blank line;
  2. only with `comparison`: `**Status:** OK` or `**Status:** REGRESSED` (from `ok`), blank line;
  3. `**Pass rate:** 66.7% (2/3)` (one decimal), with `, baseline 66.7%` appended when there's a comparison, blank line;
  4. only with `comparison`: `## Regressions`, one line per id as ``- `id` ``, then flaky ones as ``- `id` (flaky, ignored)``, blank line; then `## Fixes` the same way, blank line;
  5. only with `repeated`: `## Flaky`, lines ``- `id` passed P/R runs``, blank line;
  6. `## Failures`, lines ``- `id`: msg1; msg2`` for every failing case in `current`.

  Any section with no lines shows `_None_` instead.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
