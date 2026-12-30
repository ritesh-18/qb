import { addDays, addMonths, daysBetween, formatLocalDate, startOfLocalDay } from './dates';
import { type Invoice, type InvoiceLine, applyCredit, buildInvoice } from './invoices';
import type { Paise, PlanCatalog } from './plans';
import { prorate } from './proration';

export interface Customer {
  id: string;
  name: string;
  /** Fixed UTC offset in minutes, e.g. 330 for India. */
  tzOffsetMin: number;
  creditBalance: Paise;
}

export interface Subscription {
  id: string;
  customerId: string;
  planId: string;
  status: 'trialing' | 'active';
  /** Paid cycles are counted from here: cycle n ends at anchor + (n + 1) months. */
  anchor: number;
  /** -1 while trialing, then 0, 1, 2, ... */
  cycle: number;
  periodStart: number;
  periodEnd: number;
  trialEndsAt?: number;
}

export class BillingError extends Error {
  override name = 'BillingError';
}

export class SubscriptionService {
  private readonly customers = new Map<string, Customer>();
  private readonly subs = new Map<string, Subscription>();
  readonly invoices: Invoice[] = [];
  private subSeq = 0;
  private invoiceSeq = 0;

  constructor(
    private readonly plans: PlanCatalog,
    private readonly now: () => number,
  ) {}

  addCustomer(id: string, name: string, tzOffsetMin: number): Customer {
    const c: Customer = { id, name, tzOffsetMin, creditBalance: 0 };
    this.customers.set(id, c);
    return c;
  }

  customer(id: string): Customer {
    const c = this.customers.get(id);
    if (!c) throw new BillingError(`unknown customer ${id}`);
    return c;
  }

  subscription(id: string): Subscription {
    const s = this.subs.get(id);
    if (!s) throw new BillingError(`unknown subscription ${id}`);
    return s;
  }

  /**
   * Starts a subscription today. With a trial of N days the customer uses the
   * product free for N whole local days, and the first paid cycle starts at
   * midnight after the last trial day. Without a trial we invoice immediately.
   */
  subscribe(customerId: string, planId: string, opts: { trialDays?: number } = {}): Subscription {
    const customer = this.customer(customerId);
    this.plans.get(planId);
    const tz = customer.tzOffsetMin;
    const now = this.now();
    const today = startOfLocalDay(now, tz);
    const id = `sub_${++this.subSeq}`;

    if (opts.trialDays && opts.trialDays > 0) {
      const trialEndsAt = addDays(today, opts.trialDays);
      const sub: Subscription = {
        id, customerId, planId, status: 'trialing', anchor: trialEndsAt, cycle: -1,
        periodStart: now, periodEnd: trialEndsAt, trialEndsAt,
      };
      this.subs.set(id, sub);
      return sub;
    }

    const sub: Subscription = {
      id, customerId, planId, status: 'active', anchor: today, cycle: 0,
      periodStart: today, periodEnd: addMonths(today, 1, tz),
    };
    this.subs.set(id, sub);
    this.issue(sub, [this.cycleLine(sub)]);
    return sub;
  }

  /** Called by a scheduler every few minutes. Starts new cycles that are due and invoices them. */
  renewDue(): Invoice[] {
    const now = this.now();
    const issued: Invoice[] = [];
    for (const sub of this.subs.values()) {
      const tz = this.customer(sub.customerId).tzOffsetMin;
      while (now >= sub.periodEnd) {
        sub.cycle++;
        sub.status = 'active';
        sub.periodStart = sub.periodEnd;
        sub.periodEnd = addMonths(sub.anchor, sub.cycle + 1, tz);
        issued.push(this.issue(sub, [this.cycleLine(sub)]));
      }
    }
    return issued;
  }

  /**
   * Switches plan today. Unused days on the old plan become a credit, and the
   * new plan is charged for the same days (today counts as a day on the new plan).
   * Upgrades are invoiced now. Downgrades go to the customer's account credit.
   */
  changePlan(subId: string, newPlanId: string): Invoice | undefined {
    const sub = this.subscription(subId);
    const oldPlan = this.plans.get(sub.planId);
    const newPlan = this.plans.get(newPlanId);
    if (oldPlan.id === newPlan.id) return undefined;
    if (sub.status === 'trialing') {
      sub.planId = newPlan.id;
      return undefined;
    }

    const customer = this.customer(sub.customerId);
    const tz = customer.tzOffsetMin;
    const today = startOfLocalDay(this.now(), tz);
    const end = startOfLocalDay(sub.periodEnd, tz);
    const periodDays = daysBetween(startOfLocalDay(sub.periodStart, tz), end);
    const remaining = daysBetween(today, end);

    const credit = prorate(oldPlan.monthlyPrice, remaining, periodDays, 'up');
    const charge = prorate(newPlan.monthlyPrice, remaining, periodDays, 'down');
    sub.planId = newPlan.id;

    const net = charge - credit;
    if (net > 0) {
      return this.issue(sub, [
        { description: `${newPlan.name}, ${remaining} of ${periodDays} days`, amount: charge },
        { description: `Unused ${oldPlan.name}, ${remaining} of ${periodDays} days`, amount: -credit },
      ]);
    }
    customer.creditBalance += -net;
    return undefined;
  }

  private cycleLine(sub: Subscription): InvoiceLine {
    const plan = this.plans.get(sub.planId);
    const tz = this.customer(sub.customerId).tzOffsetMin;
    const from = formatLocalDate(sub.periodStart, tz);
    const to = formatLocalDate(sub.periodEnd - 1, tz);
    return { description: `${plan.name}, ${from} to ${to}`, amount: plan.monthlyPrice };
  }

  private issue(sub: Subscription, lines: InvoiceLine[]): Invoice {
    const customer = this.customer(sub.customerId);
    const draft = buildInvoice(`inv_${++this.invoiceSeq}`, customer.id, sub.id, this.now(), lines);
    const { invoice, creditLeft } = applyCredit(draft, customer.creditBalance);
    customer.creditBalance = creditLeft;
    this.invoices.push(invoice);
    return invoice;
  }
}
