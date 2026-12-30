// Write your solution here. Keep exported names and signatures.

export interface Usage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  /** Part of inputTokens that was read from the provider's prompt cache. */
  cachedInputTokens?: number;
}

export interface Price {
  inputPerMillion: number;
  outputPerMillion: number;
  /** Defaults to inputPerMillion. */
  cachedInputPerMillion?: number;
}

export type PricingTable = Record<string, Price>;

export interface UsageEvent {
  tenant: string;
  feature: string;
  usage: Usage;
}

export interface ReportRow {
  tenant: string;
  feature: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  cost: number;
}

export interface BudgetAlert {
  tenant: string;
  threshold: number;
  spent: number;
  limit: number;
}

// L3
export class BudgetExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BudgetExceededError';
  }
}

// L1
export function computeCost(usage: Usage, pricing: PricingTable): number {
  throw new Error('TODO');
}

export class CostTracker {
  constructor(pricing: PricingTable) {
    throw new Error('TODO: implement CostTracker');
  }

  // L2
  record(event: UsageEvent): number {
    throw new Error('TODO');
  }

  total(): number {
    throw new Error('TODO');
  }

  byTenant(): Record<string, number> {
    throw new Error('TODO');
  }

  byFeature(tenant?: string): Record<string, number> {
    throw new Error('TODO');
  }

  report(): ReportRow[] {
    throw new Error('TODO');
  }

  // L3
  setBudget(tenant: string, limit: number, thresholds: number[] = [0.5, 0.8, 1]): void {
    throw new Error('TODO');
  }

  onAlert(listener: (a: BudgetAlert) => void): void {
    throw new Error('TODO');
  }

  remaining(tenant: string): number {
    throw new Error('TODO');
  }

  guard(tenant: string, estimatedCost = 0): void {
    throw new Error('TODO');
  }

  resetPeriod(): void {
    throw new Error('TODO');
  }
}
