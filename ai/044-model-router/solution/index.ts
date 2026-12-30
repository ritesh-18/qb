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

export class BudgetExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BudgetExceededError';
  }
}

const DAY_MS = 86_400_000;
const EPS = 1e-9; // tolerate floating-point dust when comparing money

function words(s: string): string[] {
  return s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

export class ModelRouter {
  private readonly rules: Rule[];
  private readonly defaultTier: Tier;
  private readonly minConfidence: number;
  private readonly costPerCall: Record<Tier, number>;
  private readonly dailyBudget: number;
  private readonly now: () => number;
  private day = -1;
  private spent = 0;

  constructor(rules: Rule[], defaultTier: Tier, opts: RouterOptions = {}) {
    this.rules = rules;
    this.defaultTier = defaultTier;
    this.minConfidence = opts.minConfidence ?? 0.7;
    this.costPerCall = { small: 0, medium: 0, large: 0, ...opts.costPerCall };
    this.dailyBudget = opts.dailyBudget ?? Infinity;
    this.now = opts.now ?? Date.now;
  }

  route(prompt: string): RouteDecision {
    const length = prompt.length;
    const text = ` ${words(prompt).join(' ')} `;
    for (const r of this.rules) {
      const { minLength, maxLength, keywords } = r.when;
      if (minLength !== undefined && length < minLength) continue;
      if (maxLength !== undefined && length > maxLength) continue;
      if (keywords && keywords.length > 0) {
        // Whole-word (or whole-phrase) match, case-insensitive.
        const hit = keywords.some((k) => text.includes(` ${words(k).join(' ')} `));
        if (!hit) continue;
      }
      return { tier: r.tier, rule: r.name };
    }
    return { tier: this.defaultTier, rule: null };
  }

  spentToday(): number {
    this.rollDay();
    return this.spent;
  }

  async complete(prompt: string, models: Models): Promise<CompletionResult> {
    this.rollDay();
    let index = TIERS.indexOf(this.route(prompt).tier);
    // Downgrade the starting tier until it fits the budget.
    while (index >= 0 && !this.affordable(TIERS[index]!)) index--;
    if (index < 0) throw new BudgetExceededError(`daily budget of ${this.dailyBudget} exhausted`);

    const attempts: Tier[] = [];
    let best: { text: string; confidence: number; tier: Tier } | undefined;
    let cost = 0;
    let budgetLimited = false;

    for (; index < TIERS.length; index++) {
      const tier = TIERS[index]!;
      if (attempts.length > 0 && !this.affordable(tier)) {
        budgetLimited = true;
        break;
      }
      attempts.push(tier);
      this.spent += this.costPerCall[tier];
      cost += this.costPerCall[tier];
      const isLast = index === TIERS.length - 1;
      let reply: ModelReply;
      try {
        reply = await models[tier](prompt);
      } catch (err) {
        if (isLast) throw err;
        continue; // a failing tier escalates like a low-confidence answer
      }
      best = { text: reply.text, confidence: reply.confidence, tier };
      if (reply.confidence >= this.minConfidence) break;
    }

    if (!best) throw new BudgetExceededError('no tier produced an answer within the daily budget');
    return { ...best, attempts, cost, budgetLimited };
  }

  private affordable(tier: Tier): boolean {
    return this.spent + this.costPerCall[tier] <= this.dailyBudget + EPS;
  }

  private rollDay(): void {
    const day = Math.floor(this.now() / DAY_MS);
    if (day !== this.day) {
      this.day = day;
      this.spent = 0;
    }
  }
}
