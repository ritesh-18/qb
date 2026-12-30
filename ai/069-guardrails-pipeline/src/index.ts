// Write your solution here. Keep exported names and signatures.

export type Stage = 'input' | 'output';
export type Severity = 'block' | 'warn';
export type CheckResult = { pass: boolean; reason?: string };
export type CheckContext = { signal: AbortSignal };

export type Check = {
  name: string;
  stage: Stage;
  run: (text: string, ctx: CheckContext) => CheckResult | Promise<CheckResult>;
  severity?: Severity; // L2, default 'block'
  timeoutMs?: number; // L3, default from pipeline options
  onTimeout?: 'fail' | 'pass'; // L3, default 'fail'
};

// 'pass' | 'fail' are L1; 'error' | 'skipped' are L2; 'timeout' is L3
export type CheckStatus = 'pass' | 'fail' | 'error' | 'timeout' | 'skipped';

export type CheckOutcome = {
  name: string;
  status: CheckStatus;
  severity: Severity;
  reason?: string;
  durationMs: number;
};

export type Report = {
  stage: Stage;
  allowed: boolean;
  blockedBy: string | null;
  warnings: string[];
  results: CheckOutcome[];
  totalMs: number;
};

export type GuardResult = {
  status: 'ok' | 'blocked-input' | 'blocked-output';
  output: string | null;
  inputReport: Report;
  outputReport: Report | null;
};

export type PipelineOptions = {
  now?: () => number;
  mode?: 'sequential' | 'parallel'; // L3
  defaultTimeoutMs?: number; // L3
};

export class GuardrailsPipeline {
  constructor(checks: Check[], opts: PipelineOptions = {}) {
    throw new Error('TODO');
  }

  runInput(text: string): Promise<Report> {
    throw new Error('TODO');
  }

  runOutput(text: string): Promise<Report> {
    throw new Error('TODO');
  }

  async guard(input: string, llm: (input: string) => Promise<string>): Promise<GuardResult> {
    throw new Error('TODO');
  }
}
