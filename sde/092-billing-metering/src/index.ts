// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface UsageEvent {
  id: string; // idempotency key
  customerId: string;
  metric: string;
  quantity: number;
  timestamp: number;
}

export interface TimeRange {
  from?: number; // inclusive
  to?: number; // exclusive
}

export class IdempotencyConflictError extends Error {
  constructor(id: string) {
    super(`event ${id} was already recorded with different data`);
    this.name = 'IdempotencyConflictError';
  }
}

export class UsageMeter {
  record(event: UsageEvent): boolean {
    throw new Error('TODO');
  }

  total(customerId: string, metric: string, range?: TimeRange): number {
    throw new Error('TODO');
  }

  totalsByCustomer(metric: string, range?: TimeRange): Record<string, number> {
    throw new Error('TODO');
  }
}

// L2
export interface Tier {
  upTo: number | null; // null = unbounded, only allowed on the last tier
  unitPriceCents: number;
}

export interface PricingPlan {
  id: string;
  baseFeeCents: number; // used in L3
  freeQuota: number;
  tiers: Tier[];
}

export function priceUsage(quantity: number, plan: Pick<PricingPlan, 'freeQuota' | 'tiers'>): number {
  throw new Error('TODO');
}

// L3
export interface PlanChange {
  at: number;
  plan: PricingPlan;
}

export interface InvoiceLine {
  planId: string;
  from: number;
  to: number;
  baseCents: number;
  usageQuantity: number;
  freeQuota: number;
  usageCents: number;
}

export interface Invoice {
  customerId: string;
  metric: string;
  periodStart: number;
  periodEnd: number;
  lines: InvoiceLine[];
  totalCents: number;
}

export interface InvoiceRequest {
  customerId: string;
  metric: string;
  periodStart: number;
  periodEnd: number;
  planChanges: PlanChange[];
}

export function generateInvoice(meter: UsageMeter, req: InvoiceRequest): Invoice {
  throw new Error('TODO');
}
