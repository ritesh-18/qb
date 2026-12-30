// Reference solution: input/output guardrails with severities, short-circuit, timeouts and reports.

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
  mode?: 'sequential' | 'parallel';
  defaultTimeoutMs?: number;
};

class TimeoutError extends Error {}

export class GuardrailsPipeline {
  private readonly checks: Check[];
  private readonly now: () => number;
  private readonly mode: 'sequential' | 'parallel';
  private readonly defaultTimeoutMs: number;

  constructor(checks: Check[], opts: PipelineOptions = {}) {
    const seen = new Set<string>();
    for (const c of checks) {
      if (seen.has(c.name)) throw new Error(`duplicate check name: ${c.name}`);
      seen.add(c.name);
      if (c.timeoutMs !== undefined && !(c.timeoutMs > 0)) throw new RangeError(`timeoutMs must be > 0 (${c.name})`);
    }
    this.checks = [...checks];
    this.now = opts.now ?? (() => Date.now());
    this.mode = opts.mode ?? 'sequential';
    this.defaultTimeoutMs = opts.defaultTimeoutMs ?? 1000;
    if (!(this.defaultTimeoutMs > 0)) throw new RangeError('defaultTimeoutMs must be > 0');
  }

  runInput(text: string): Promise<Report> {
    return this.runStage('input', text);
  }

  runOutput(text: string): Promise<Report> {
    return this.runStage('output', text);
  }

  async guard(input: string, llm: (input: string) => Promise<string>): Promise<GuardResult> {
    const inputReport = await this.runInput(input);
    if (!inputReport.allowed) return { status: 'blocked-input', output: null, inputReport, outputReport: null };
    const output = await llm(input); // LLM errors propagate to the caller
    const outputReport = await this.runOutput(output);
    if (!outputReport.allowed) return { status: 'blocked-output', output: null, inputReport, outputReport };
    return { status: 'ok', output, inputReport, outputReport };
  }

  private async runStage(stage: Stage, text: string): Promise<Report> {
    const checks = this.checks.filter((c) => c.stage === stage);
    const started = this.now();
    let results: CheckOutcome[];

    if (this.mode === 'parallel') {
      results = await Promise.all(checks.map((c) => this.runOne(c, text)));
    } else {
      results = [];
      let blocked = false;
      for (const c of checks) {
        if (blocked) {
          // short-circuit: once blocked, later checks cost time and money for nothing
          results.push({ name: c.name, status: 'skipped', severity: c.severity ?? 'block', durationMs: 0 });
          continue;
        }
        const r = await this.runOne(c, text);
        results.push(r);
        if (r.severity === 'block' && this.isFailure(r, c)) blocked = true;
      }
    }

    let blockedBy: string | null = null;
    const warnings: string[] = [];
    results.forEach((r, i) => {
      const c = checks[i]!;
      const degradedPass = r.status === 'timeout' && (c.onTimeout ?? 'fail') === 'pass';
      if (this.isFailure(r, c)) {
        if (r.severity === 'block') blockedBy ??= r.name;
        else warnings.push(r.name);
      } else if (degradedPass) {
        warnings.push(r.name);
      }
    });

    return { stage, allowed: blockedBy === null, blockedBy, warnings, results, totalMs: this.now() - started };
  }

  private isFailure(r: CheckOutcome, c: Check): boolean {
    if (r.status === 'fail' || r.status === 'error') return true;
    if (r.status === 'timeout') return (c.onTimeout ?? 'fail') === 'fail'; // fail closed by default
    return false;
  }

  private async runOne(check: Check, text: string): Promise<CheckOutcome> {
    const severity = check.severity ?? 'block';
    const timeoutMs = check.timeoutMs ?? this.defaultTimeoutMs;
    const controller = new AbortController();
    const start = this.now();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new TimeoutError(`timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });
    // .then() also turns a synchronous throw inside run() into a rejection
    const work = Promise.resolve().then(() => check.run(text, { signal: controller.signal }));

    try {
      const res = await Promise.race([work, timeout]);
      const outcome: CheckOutcome = { name: check.name, status: res.pass ? 'pass' : 'fail', severity, durationMs: this.now() - start };
      if (res.reason !== undefined) outcome.reason = res.reason;
      return outcome;
    } catch (e) {
      const status: CheckStatus = e instanceof TimeoutError ? 'timeout' : 'error';
      const reason = e instanceof Error ? e.message : String(e);
      return { name: check.name, status, severity, reason, durationMs: this.now() - start };
    } finally {
      clearTimeout(timer);
      work.catch(() => {}); // a late rejection after a timeout must not become unhandled
    }
  }
}
