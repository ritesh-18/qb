// Write your solution here. Keep exported names and signatures.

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

// L1
export function runCheck(check: Check, output: string): string | null {
  throw new Error('TODO');
}

export async function runSuite(system: System, cases: TestCase[]): Promise<SuiteResult> {
  throw new Error('TODO');
}

// L2
export function toBaseline(result: SuiteResult): Baseline {
  throw new Error('TODO');
}

export function compareToBaseline(baseline: Baseline, current: SuiteResult, opts: CompareOptions = {}): Comparison {
  throw new Error('TODO');
}

// L3
export async function runRepeated(system: System, cases: TestCase[], runs: number): Promise<RepeatedResult> {
  throw new Error('TODO');
}

export function renderMarkdownReport(input: ReportInput): string {
  throw new Error('TODO');
}
