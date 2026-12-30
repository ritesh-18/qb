// Write your solution here. Keep exported names and signatures.

export type Severity = 'low' | 'medium' | 'high';
export type TermConfig = { term: string; category?: string; severity?: Severity };
export type ModerationMatch = {
  term: string;
  category: string;
  severity: Severity;
  start: number;
  end: number;
  text: string;
};
export type ModerationResult = {
  flagged: boolean;
  action: 'allow' | 'flag' | 'block';
  maxSeverity: Severity | null;
  categories: string[];
  matches: ModerationMatch[];
};
export type FilterOptions = {
  terms: Array<string | TermConfig>;
  detectObfuscation?: boolean; // L2
  allowlist?: string[]; // L3
  blockAt?: Severity; // L3
};

export class ModerationFilter {
  constructor(opts: FilterOptions) {
    throw new Error('TODO');
  }

  check(text: string): ModerationResult {
    throw new Error('TODO');
  }

  mask(text: string): string {
    throw new Error('TODO');
  }
}
