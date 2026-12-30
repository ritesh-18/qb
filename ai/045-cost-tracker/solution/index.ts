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

export class BudgetExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BudgetExceededError';
  }
}

function checkCount(name: string, n: number): void {
  if (!Number.isFinite(n) || n < 0) throw new RangeError(`${name} must be a non-negative number`);
}

export function computeCost(usage: Usage, pricing: PricingTable): number {
  const price = pricing[usage.model];
  if (!price) throw new Error(`unknown model: ${usage.model}`);
  const cached = usage.cachedInputTokens ?? 0;
  checkCount('inputTokens', usage.inputTokens);
  checkCount('outputTokens', usage.outputTokens);
  checkCount('cachedInputTokens', cached);
  if (cached > usage.inputTokens) throw new RangeError('cachedInputTokens cannot exceed inputTokens');
  const cachedRate = price.cachedInputPerMillion ?? price.inputPerMillion;
  return (
    ((usage.inputTokens - cached) * price.inputPerMillion +
      cached * cachedRate +
      usage.outputTokens * price.outputPerMillion) /
    1_000_000
  );
}

interface Budget {
  limit: number;
  thresholds: number[];
  fired: Set<number>;
}

export class CostTracker {
  private readonly pricing: PricingTable;
  private readonly rows = new Map<string, ReportRow>(); // key: tenant \0 feature
  private readonly spentByTenant = new Map<string, number>();
  private readonly budgets = new Map<string, Budget>();
  private readonly listeners: Array<(a: BudgetAlert) => void> = [];

  constructor(pricing: PricingTable) {
    this.pricing = pricing;
  }

  record(event: UsageEvent): number {
    const cost = computeCost(event.usage, this.pricing); // validate before mutating anything
    const key = `${event.tenant}\u0000${event.feature}`;
    let row = this.rows.get(key);
    if (!row) {
      row = { tenant: event.tenant, feature: event.feature, calls: 0, inputTokens: 0, outputTokens: 0, cost: 0 };
      this.rows.set(key, row);
    }
    row.calls++;
    row.inputTokens += event.usage.inputTokens;
    row.outputTokens += event.usage.outputTokens;
    row.cost += cost;
    const spent = (this.spentByTenant.get(event.tenant) ?? 0) + cost;
    this.spentByTenant.set(event.tenant, spent);
    this.checkAlerts(event.tenant, spent);
    return cost;
  }

  total(): number {
    let sum = 0;
    for (const v of this.spentByTenant.values()) sum += v;
    return sum;
  }

  byTenant(): Record<string, number> {
    return Object.fromEntries(this.spentByTenant);
  }

  byFeature(tenant?: string): Record<string, number> {
    const out: Record<string, number> = {};
    for (const r of this.rows.values()) {
      if (tenant !== undefined && r.tenant !== tenant) continue;
      out[r.feature] = (out[r.feature] ?? 0) + r.cost;
    }
    return out;
  }

  report(): ReportRow[] {
    return [...this.rows.values()]
      .map((r) => ({ ...r }))
      .sort((a, b) => b.cost - a.cost || a.tenant.localeCompare(b.tenant) || a.feature.localeCompare(b.feature));
  }

  setBudget(tenant: string, limit: number, thresholds: number[] = [0.5, 0.8, 1]): void {
    if (!(limit > 0)) throw new RangeError('limit must be > 0');
    const sorted = [...new Set(thresholds)].sort((a, b) => a - b);
    const spent = this.spentByTenant.get(tenant) ?? 0;
    // Thresholds already passed when the budget is set don't fire later.
    const fired = new Set(sorted.filter((t) => spent >= t * limit));
    this.budgets.set(tenant, { limit, thresholds: sorted, fired });
  }

  onAlert(listener: (a: BudgetAlert) => void): void {
    this.listeners.push(listener);
  }

  remaining(tenant: string): number {
    const b = this.budgets.get(tenant);
    if (!b) return Infinity;
    return Math.max(0, b.limit - (this.spentByTenant.get(tenant) ?? 0));
  }

  guard(tenant: string, estimatedCost = 0): void {
    const b = this.budgets.get(tenant);
    if (!b) return;
    const spent = this.spentByTenant.get(tenant) ?? 0;
    if (spent >= b.limit || spent + estimatedCost > b.limit) {
      throw new BudgetExceededError(`tenant ${tenant} would exceed its budget of ${b.limit}`);
    }
  }

  resetPeriod(): void {
    this.spentByTenant.clear();
    this.rows.clear();
    for (const b of this.budgets.values()) b.fired.clear();
  }

  private checkAlerts(tenant: string, spent: number): void {
    const b = this.budgets.get(tenant);
    if (!b) return;
    for (const t of b.thresholds) {
      if (b.fired.has(t) || spent < t * b.limit) continue;
      b.fired.add(t);
      for (const l of this.listeners) l({ tenant, threshold: t, spent, limit: b.limit });
    }
  }
}
