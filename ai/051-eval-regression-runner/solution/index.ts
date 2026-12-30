export type System = (input: string) => Promise<string>;

export type Check =
  | { type: 'contains'; value: string }
  | { type: 'notContains'; value: string }
  | { type: 'equals'; value: string }
  | { type: 'regex'; pattern: string; flags?: string }
  | { type: 'maxLength'; value: number }
  | { type: 'json' };

export interface TestCase {
  id: string;
  input: string;
  checks: Check[];
}

export interface CaseResult {
  id: string;
  passed: boolean;
  output: string;
  failures: string[];
  error?: string;
}

export interface SuiteResult {
  results: CaseResult[];
  passed: number;
  failed: number;
  passRate: number;
}

export type Baseline = Record<string, boolean>;

export interface CompareOptions {
  maxRegressions?: number;
  maxPassRateDrop?: number;
  /** L3: ids known to be flaky; their regressions are reported but don't fail the gate. */
  flaky?: string[];
}

export interface Comparison {
  regressions: string[];
  flakyRegressions: string[];
  fixes: string[];
  newCases: string[];
  removedCases: string[];
  baselinePassRate: number;
  currentPassRate: number;
  passRateDelta: number;
  ok: boolean;
}

export interface RepeatedCase {
  id: string;
  passes: number;
  runs: number;
  status: 'pass' | 'fail' | 'flaky';
}

export interface RepeatedResult {
  runs: number;
  cases: RepeatedCase[];
  flaky: string[];
}

export interface ReportInput {
  current: SuiteResult;
  comparison?: Comparison;
  repeated?: RepeatedResult;
}

// ---------- L1 ----------

export function runCheck(check: Check, output: string): string | null {
  switch (check.type) {
    case 'contains':
      return output.includes(check.value) ? null : `missing "${check.value}"`;
    case 'notContains':
      return output.includes(check.value) ? `should not contain "${check.value}"` : null;
    case 'equals':
      return output.trim() === check.value.trim() ? null : `expected "${check.value}"`;
    case 'regex':
      return new RegExp(check.pattern, check.flags).test(output) ? null : `does not match /${check.pattern}/${check.flags ?? ''}`;
    case 'maxLength':
      return output.length <= check.value ? null : `longer than ${check.value} chars`;
    case 'json':
      try {
        JSON.parse(output);
        return null;
      } catch {
        return 'not valid JSON';
      }
  }
}

const rate = (passed: number, total: number) => (total === 0 ? 0 : passed / total);

export async function runSuite(system: System, cases: TestCase[]): Promise<SuiteResult> {
  const ids = new Set<string>();
  for (const c of cases) {
    if (ids.has(c.id)) throw new Error(`duplicate case id: ${c.id}`);
    ids.add(c.id);
  }
  const results: CaseResult[] = [];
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
  const passed = results.filter((r) => r.passed).length;
  return { results, passed, failed: results.length - passed, passRate: rate(passed, results.length) };
}

// ---------- L2 ----------

export function toBaseline(result: SuiteResult): Baseline {
  return Object.fromEntries(result.results.map((r) => [r.id, r.passed]));
}

export function compareToBaseline(baseline: Baseline, current: SuiteResult, opts: CompareOptions = {}): Comparison {
  const flaky = new Set(opts.flaky ?? []);
  const regressions: string[] = [];
  const flakyRegressions: string[] = [];
  const fixes: string[] = [];
  const newCases: string[] = [];
  const seen = new Set<string>();
  for (const r of current.results) {
    seen.add(r.id);
    if (!(r.id in baseline)) { newCases.push(r.id); continue; }
    const before = baseline[r.id]!;
    if (before && !r.passed) (flaky.has(r.id) ? flakyRegressions : regressions).push(r.id);
    if (!before && r.passed) fixes.push(r.id);
  }
  const removedCases = Object.keys(baseline).filter((id) => !seen.has(id));
  const values = Object.values(baseline);
  const baselinePassRate = rate(values.filter(Boolean).length, values.length);
  const currentPassRate = current.passRate;
  const passRateDelta = currentPassRate - baselinePassRate;
  const ok =
    regressions.length <= (opts.maxRegressions ?? 0) &&
    -passRateDelta <= (opts.maxPassRateDrop ?? 0.05) + 1e-9; // tolerance for float noise
  return { regressions, flakyRegressions, fixes, newCases, removedCases, baselinePassRate, currentPassRate, passRateDelta, ok };
}

// ---------- L3 ----------

export async function runRepeated(system: System, cases: TestCase[], runs: number): Promise<RepeatedResult> {
  if (!Number.isInteger(runs) || runs < 1) throw new RangeError('runs must be an integer >= 1');
  const passes = new Map<string, number>(cases.map((c) => [c.id, 0]));
  for (let i = 0; i < runs; i++) {
    const suite = await runSuite(system, cases);
    for (const r of suite.results) if (r.passed) passes.set(r.id, passes.get(r.id)! + 1);
  }
  const out: RepeatedCase[] = cases.map((c) => {
    const p = passes.get(c.id)!;
    return { id: c.id, passes: p, runs, status: p === runs ? 'pass' : p === 0 ? 'fail' : 'flaky' };
  });
  return { runs, cases: out, flaky: out.filter((c) => c.status === 'flaky').map((c) => c.id) };
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const list = (items: string[]) => (items.length === 0 ? ['_None_'] : items);

export function renderMarkdownReport({ current, comparison, repeated }: ReportInput): string {
  const lines: string[] = ['# Eval report', ''];
  if (comparison) lines.push(`**Status:** ${comparison.ok ? 'OK' : 'REGRESSED'}`, '');
  const total = current.results.length;
  let passLine = `**Pass rate:** ${pct(current.passRate)} (${current.passed}/${total})`;
  if (comparison) passLine += `, baseline ${pct(comparison.baselinePassRate)}`;
  lines.push(passLine, '');

  if (comparison) {
    lines.push(
      '## Regressions',
      ...list([
        ...comparison.regressions.map((id) => `- \`${id}\``),
        ...comparison.flakyRegressions.map((id) => `- \`${id}\` (flaky, ignored)`),
      ]),
      '',
    );
    lines.push('## Fixes', ...list(comparison.fixes.map((id) => `- \`${id}\``)), '');
  }
  if (repeated) {
    lines.push(
      '## Flaky',
      ...list(repeated.cases.filter((c) => c.status === 'flaky').map((c) => `- \`${c.id}\` passed ${c.passes}/${c.runs} runs`)),
      '',
    );
  }
  lines.push('## Failures', ...list(current.results.filter((r) => !r.passed).map((r) => `- \`${r.id}\`: ${r.failures.join('; ')}`)));
  return lines.join('\n') + '\n';
}
