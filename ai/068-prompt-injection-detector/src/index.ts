// Write your solution here. Keep exported names and signatures.

export type Source = 'user' | 'retrieved' | 'tool';
export type Rule = { id: string; pattern: RegExp; weight: number; sources?: Source[] };
export type RuleMatch = { rule: string; weight: number; index: number; text: string };
export type Assessment = { score: number; matches: RuleMatch[]; suspicious: boolean };
export type Policy = { sanitizeAt: number; blockAt: number };
export type Decision = {
  action: 'allow' | 'sanitize' | 'block';
  score: number;
  matches: RuleMatch[];
  text: string | null;
};

/** Fill in the rules described in the README (ids, patterns, weights, sources). */
export const DEFAULT_RULES: Rule[] = [];

// L1
export function normalize(text: string): string {
  throw new Error('TODO');
}

// L3
export function wrapUntrusted(text: string, source: 'retrieved' | 'tool'): string {
  throw new Error('TODO');
}

export class InjectionDetector {
  readonly threshold: number = 0.5;
  readonly untrustedMultiplier: number = 1.5;

  constructor(opts: { rules?: Rule[]; threshold?: number; untrustedMultiplier?: number } = {}) {
    throw new Error('TODO');
  }

  // ---------- L1 ----------

  score(text: string): Assessment {
    throw new Error('TODO');
  }

  isSuspicious(text: string): boolean {
    throw new Error('TODO');
  }

  // ---------- L2 ----------

  assess(input: { source: Source; text: string }): Assessment {
    throw new Error('TODO');
  }

  // ---------- L3 ----------

  decide(input: { source: Source; text: string }, policy: Policy = { sanitizeAt: 0.3, blockAt: 0.7 }): Decision {
    throw new Error('TODO');
  }
}
