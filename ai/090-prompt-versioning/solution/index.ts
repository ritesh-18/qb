export type PromptVersion = {
  name: string;
  version: number;
  template: string;
  variables: string[];
  createdAt: number;
  note?: string;
};

export type VersionRef = number | string;

export type DiffLine = { op: ' ' | '+' | '-'; line: string };

export type Usage = { latencyMs: number; tokens: number; success: boolean };

export type VersionStats = {
  version: number;
  calls: number;
  successRate: number;
  avgLatencyMs: number;
  avgTokens: number;
};

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

const VAR_RE = /\{\{\s*(\w+)\s*\}\}/g;
const LABEL_RE = /^[a-z][a-z0-9-]*$/;

type Entry = {
  versions: PromptVersion[]; // index = version - 1
  labels: Map<string, number>;
  history: Map<string, number[]>; // label -> earlier versions, most recent last
  usage: Map<number, { calls: number; ok: number; latency: number; tokens: number }>;
};

function lineDiff(a: string[], b: string[]): DiffLine[] {
  // dp[i][j] = LCS length of a[i..] and b[j..]
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }
  const out: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { out.push({ op: ' ', line: a[i]! }); i++; j++; }
    else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) out.push({ op: '-', line: a[i++]! });
    else out.push({ op: '+', line: b[j++]! });
  }
  while (i < a.length) out.push({ op: '-', line: a[i++]! });
  while (j < b.length) out.push({ op: '+', line: b[j++]! });
  return out;
}

export class PromptRegistry {
  private readonly prompts = new Map<string, Entry>();
  private readonly now: () => number;

  constructor(opts: { now?: () => number } = {}) {
    this.now = opts.now ?? Date.now;
  }

  register(name: string, template: string, note?: string): PromptVersion {
    if (!name.trim()) throw new Error('prompt name must not be empty');
    if (!template.trim()) throw new Error('template must not be empty');
    const entry: Entry = this.prompts.get(name) ?? { versions: [], labels: new Map(), history: new Map(), usage: new Map() };
    const latest = entry.versions[entry.versions.length - 1];
    if (latest && latest.template === template) return this.copy(latest); // no-op re-register
    const variables = [...new Set([...template.matchAll(VAR_RE)].map((m) => m[1]!))];
    const v: PromptVersion = { name, version: entry.versions.length + 1, template, variables, createdAt: this.now() };
    if (note !== undefined) v.note = note;
    entry.versions.push(v);
    this.prompts.set(name, entry);
    return this.copy(v);
  }

  get(name: string, ref: VersionRef = 'latest'): PromptVersion {
    return this.copy(this.resolve(name, ref));
  }

  list(name: string): PromptVersion[] {
    return this.entry(name).versions.map((v) => this.copy(v));
  }

  render(name: string, vars: Record<string, string | number>, ref: VersionRef = 'latest'): string {
    const v = this.resolve(name, ref);
    const missing = v.variables.filter((x) => !(x in vars));
    if (missing.length) throw new Error(`missing variable: ${missing.join(', ')}`);
    // One pass: a value that itself contains {{x}} is not expanded again.
    return v.template.replace(VAR_RE, (_m, key: string) => String(vars[key]));
  }

  setLabel(name: string, label: string, version: number): void {
    if (!LABEL_RE.test(label) || label === 'latest') throw new Error(`invalid label: ${label}`);
    const entry = this.entry(name);
    if (!entry.versions[version - 1]) throw new NotFoundError(`${name} has no version ${version}`);
    const prev = entry.labels.get(label);
    if (prev === version) return;
    if (prev !== undefined) {
      const h = entry.history.get(label) ?? [];
      h.push(prev);
      entry.history.set(label, h);
    }
    entry.labels.set(label, version);
  }

  labels(name: string): Record<string, number> {
    return Object.fromEntries(this.entry(name).labels);
  }

  diff(name: string, from: VersionRef, to: VersionRef): DiffLine[] {
    return lineDiff(this.resolve(name, from).template.split('\n'), this.resolve(name, to).template.split('\n'));
  }

  rollback(name: string, label: string): PromptVersion {
    const entry = this.entry(name);
    if (!entry.labels.has(label)) throw new NotFoundError(`${name} has no label ${label}`);
    const prev = entry.history.get(label)?.pop();
    if (prev === undefined) throw new Error(`label ${label} has no previous version to roll back to`);
    entry.labels.set(label, prev); // not pushed to history: rolling back twice walks further back
    return this.copy(entry.versions[prev - 1]!);
  }

  recordUsage(name: string, version: number, usage: Usage): void {
    const entry = this.entry(name);
    if (!entry.versions[version - 1]) throw new NotFoundError(`${name} has no version ${version}`);
    if (usage.latencyMs < 0 || usage.tokens < 0) throw new RangeError('latency and tokens must be >= 0');
    const s = entry.usage.get(version) ?? { calls: 0, ok: 0, latency: 0, tokens: 0 };
    s.calls++;
    if (usage.success) s.ok++;
    s.latency += usage.latencyMs;
    s.tokens += usage.tokens;
    entry.usage.set(version, s);
  }

  stats(name: string): VersionStats[] {
    const entry = this.entry(name);
    return entry.versions.map(({ version }) => {
      const s = entry.usage.get(version);
      if (!s) return { version, calls: 0, successRate: 0, avgLatencyMs: 0, avgTokens: 0 };
      return { version, calls: s.calls, successRate: s.ok / s.calls, avgLatencyMs: s.latency / s.calls, avgTokens: s.tokens / s.calls };
    });
  }

  // ---------- internals ----------

  private entry(name: string): Entry {
    const e = this.prompts.get(name);
    if (!e) throw new NotFoundError(`unknown prompt: ${name}`);
    return e;
  }

  private resolve(name: string, ref: VersionRef): PromptVersion {
    const entry = this.entry(name);
    let n: number | undefined;
    if (typeof ref === 'number') n = ref;
    else if (ref === 'latest') n = entry.versions.length;
    else n = entry.labels.get(ref);
    const v = n === undefined ? undefined : entry.versions[n - 1];
    if (!v) throw new NotFoundError(`${name} has no version ${String(ref)}`);
    return v;
  }

  private copy(v: PromptVersion): PromptVersion {
    return { ...v, variables: [...v.variables] };
  }
}
