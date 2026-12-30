// Write your solution here. Keep exported names and signatures.

export type Tier = 'small' | 'medium' | 'large';
export const TIERS: readonly Tier[] = ['small', 'medium', 'large'];

export interface RuleCondition {
  minLength?: number;
  maxLength?: number;
  keywords?: string[];
}

export interface Rule {
  name: string;
  tier: Tier;
  when: RuleCondition;
}

export interface RouteDecision {
  tier: Tier;
  rule: string | null;
}

export interface ModelReply {
  text: string;
  confidence: number;
}

export type Model = (prompt: string) => Promise<ModelReply>;
export type Models = Record<Tier, Model>;

export interface CompletionResult {
  text: string;
  tier: Tier;
  confidence: number;
  attempts: Tier[];
  cost: number;
  budgetLimited: boolean;
}

export interface RouterOptions {
  /** L2: escalate when confidence is below this. Default 0.7. */
  minConfidence?: number;
  /** L3: dollars per call for each tier. Default: all 0. */
  costPerCall?: Partial<Record<Tier, number>>;
  /** L3: dollars per UTC day. Default Infinity. */
  dailyBudget?: number;
  /** L3: injected clock. Default Date.now. */
  now?: () => number;
}

// L3
export class BudgetExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BudgetExceededError';
  }
}

export class ModelRouter {
  constructor(rules: Rule[], defaultTier: Tier, opts: RouterOptions = {}) {
    throw new Error('TODO: implement ModelRouter');
  }

  // L1
  route(prompt: string): RouteDecision {
    throw new Error('TODO');
  }

  // L2 (L3 adds budget rules)
  async complete(prompt: string, models: Models): Promise<CompletionResult> {
    throw new Error('TODO');
  }

  // L3
  spentToday(): number {
    throw new Error('TODO');
  }
}
