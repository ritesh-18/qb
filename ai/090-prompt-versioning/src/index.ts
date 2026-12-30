// Write your solution here. Keep exported names and signatures.

export type PromptVersion = {
  name: string;
  version: number;
  template: string;
  variables: string[];
  createdAt: number;
  note?: string;
};

/** A version number, 'latest', or (L2) a label such as 'prod'. */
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

export class PromptRegistry {
  constructor(opts?: { now?: () => number }) {
    throw new Error('TODO: implement PromptRegistry');
  }

  // L1
  register(name: string, template: string, note?: string): PromptVersion {
    throw new Error('TODO');
  }

  get(name: string, ref?: VersionRef): PromptVersion {
    throw new Error('TODO');
  }

  list(name: string): PromptVersion[] {
    throw new Error('TODO');
  }

  render(name: string, vars: Record<string, string | number>, ref?: VersionRef): string {
    throw new Error('TODO');
  }

  // L2
  setLabel(name: string, label: string, version: number): void {
    throw new Error('TODO');
  }

  labels(name: string): Record<string, number> {
    throw new Error('TODO');
  }

  diff(name: string, from: VersionRef, to: VersionRef): DiffLine[] {
    throw new Error('TODO');
  }

  // L3
  rollback(name: string, label: string): PromptVersion {
    throw new Error('TODO');
  }

  recordUsage(name: string, version: number, usage: Usage): void {
    throw new Error('TODO');
  }

  stats(name: string): VersionStats[] {
    throw new Error('TODO');
  }
}
