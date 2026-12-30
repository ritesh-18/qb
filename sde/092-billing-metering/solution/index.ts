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

export interface Tier {
  upTo: number | null; // null = unbounded, only allowed on the last tier
  unitPriceCents: number;
}

export interface PricingPlan {
  id: string;
  baseFeeCents: number; // L3
  freeQuota: number;
  tiers: Tier[];
}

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

const bucketKey = (customerId: string, metric: string) => `${customerId}\u0000${metric}`;

export class UsageMeter {
  private readonly byId = new Map<string, UsageEvent>();
  private readonly buckets = new Map<string, UsageEvent[]>();

  record(event: UsageEvent): boolean {
    if (!event.id) throw new RangeError('id is required');
    if (!Number.isFinite(event.quantity) || event.quantity < 0) {
      throw new RangeError('quantity must be a finite number >= 0');
    }
    if (!Number.isFinite(event.timestamp)) throw new RangeError('timestamp must be finite');

    const prev = this.byId.get(event.id);
    if (prev) {
      // Same key, same payload: a retry. Same key, different payload: a bug upstream.
      if (
        prev.customerId !== event.customerId ||
        prev.metric !== event.metric ||
        prev.quantity !== event.quantity ||
        prev.timestamp !== event.timestamp
      ) {
        throw new IdempotencyConflictError(event.id);
      }
      return false;
    }
    const copy = { ...event };
    this.byId.set(copy.id, copy);
    const key = bucketKey(copy.customerId, copy.metric);
    let list = this.buckets.get(key);
    if (!list) this.buckets.set(key, (list = []));
    list.push(copy);
    return true;
  }

  total(customerId: string, metric: string, range: TimeRange = {}): number {
    const list = this.buckets.get(bucketKey(customerId, metric)) ?? [];
    let sum = 0;
    for (const e of list) if (inRange(e.timestamp, range)) sum += e.quantity;
    return sum;
  }

  totalsByCustomer(metric: string, range: TimeRange = {}): Record<string, number> {
    const out: Record<string, number> = {};
    for (const e of this.byId.values()) {
      if (e.metric !== metric || !inRange(e.timestamp, range)) continue;
      out[e.customerId] = (out[e.customerId] ?? 0) + e.quantity;
    }
    return out;
  }
}

function inRange(t: number, { from = -Infinity, to = Infinity }: TimeRange): boolean {
  return t >= from && t < to;
}

function validatePlan(plan: Pick<PricingPlan, 'freeQuota' | 'tiers'>): void {
  if (!(plan.freeQuota >= 0)) throw new RangeError('freeQuota must be >= 0');
  if (plan.tiers.length === 0) throw new RangeError('at least one tier is required');
  let prev = 0;
  plan.tiers.forEach((t, i) => {
    const last = i === plan.tiers.length - 1;
    if (!(t.unitPriceCents >= 0)) throw new RangeError('tier price must be >= 0');
    if (t.upTo === null) {
      if (!last) throw new RangeError('only the last tier may be unbounded');
      return;
    }
    if (last) throw new RangeError('the last tier must be unbounded (upTo: null)');
    if (!(t.upTo > prev)) throw new RangeError('tier bounds must be strictly increasing');
    prev = t.upTo;
  });
}

/** Graduated pricing: each unit is charged at the price of the tier it falls into. */
export function priceUsage(quantity: number, plan: Pick<PricingPlan, 'freeQuota' | 'tiers'>): number {
  if (!Number.isFinite(quantity) || quantity < 0) throw new RangeError('quantity must be >= 0');
  validatePlan(plan);
  const billable = Math.max(0, quantity - plan.freeQuota);
  let cents = 0;
  let lower = 0;
  for (const tier of plan.tiers) {
    if (billable <= lower) break;
    const upper = tier.upTo ?? Infinity;
    cents += (Math.min(billable, upper) - lower) * tier.unitPriceCents;
    lower = upper;
  }
  return Math.round(cents);
}

export function generateInvoice(meter: UsageMeter, req: InvoiceRequest): Invoice {
  const { customerId, metric, periodStart, periodEnd } = req;
  if (!(periodEnd > periodStart)) throw new RangeError('periodEnd must be after periodStart');

  // Stable sort: two changes at the same instant, the later one in the input wins.
  const changes = req.planChanges
    .map((c, i) => ({ ...c, i }))
    .sort((a, b) => a.at - b.at || a.i - b.i);

  let current: PricingPlan | undefined;
  const boundaries: { at: number; plan: PricingPlan }[] = [];
  for (const c of changes) {
    if (c.at <= periodStart) current = c.plan;
    else if (c.at < periodEnd) boundaries.push({ at: c.at, plan: c.plan });
  }
  if (!current) throw new Error('no plan in effect at periodStart');

  const periodLen = periodEnd - periodStart;
  const lines: InvoiceLine[] = [];
  let from = periodStart;
  let plan = current;
  for (const b of [...boundaries, { at: periodEnd, plan: current }]) {
    if (b.at > from) lines.push(buildLine(meter, customerId, metric, plan, from, b.at, periodLen));
    from = b.at;
    plan = b.plan;
  }

  const totalCents = lines.reduce((s, l) => s + l.baseCents + l.usageCents, 0);
  return { customerId, metric, periodStart, periodEnd, lines, totalCents };
}

function buildLine(
  meter: UsageMeter,
  customerId: string,
  metric: string,
  plan: PricingPlan,
  from: number,
  to: number,
  periodLen: number,
): InvoiceLine {
  const fraction = (to - from) / periodLen;
  const freeQuota = Math.floor(plan.freeQuota * fraction); // whole units only, rule stated in README
  const usageQuantity = meter.total(customerId, metric, { from, to });
  return {
    planId: plan.id,
    from,
    to,
    baseCents: Math.round(plan.baseFeeCents * fraction),
    usageQuantity,
    freeQuota,
    usageCents: priceUsage(usageQuantity, { freeQuota, tiers: plan.tiers }),
  };
}
