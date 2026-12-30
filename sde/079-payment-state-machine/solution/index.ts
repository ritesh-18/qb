export type PaymentState = 'created' | 'authorized' | 'captured' | 'partially_refunded' | 'refunded' | 'voided' | 'failed';

export interface Payment {
  id: string;
  amount: number; // paise
  state: PaymentState;
  authorizedAmount: number;
  capturedAmount: number;
  refundedAmount: number;
}

export type WebhookType = 'payment.authorized' | 'payment.captured' | 'payment.failed' | 'refund.succeeded';

export interface WebhookEvent {
  eventId: string;
  type: WebhookType;
  paymentId: string;
  amount?: number;
  refundId?: string;
}

export type WebhookResult = 'applied' | 'duplicate' | 'ignored';

export interface LedgerEntry {
  paymentId: string;
  type: 'capture' | 'refund';
  amount: number;
  refundId?: string;
}

export interface ProviderRecord {
  paymentId: string;
  type: 'capture' | 'refund';
  amount: number;
}

export type DiscrepancyKind = 'missing_in_ledger' | 'missing_in_report' | 'amount_mismatch';

export interface Discrepancy {
  paymentId: string;
  type: 'capture' | 'refund';
  kind: DiscrepancyKind;
  ledgerAmount: number;
  reportAmount: number;
}

export interface ReconcileResult {
  matched: number;
  discrepancies: Discrepancy[];
}

export class InvalidTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidTransitionError';
  }
}

function checkAmount(n: number): void {
  if (!Number.isInteger(n) || n <= 0) throw new RangeError('amount must be a positive integer (paise)');
}

export class PaymentProcessor {
  private readonly payments = new Map<string, Payment>();
  private readonly seenEvents = new Set<string>();
  private readonly refundIds = new Set<string>();
  private readonly entries: LedgerEntry[] = [];
  private nextRefund = 1;

  create(id: string, amount: number): Payment {
    if (this.payments.has(id)) throw new Error(`payment ${id} already exists`);
    checkAmount(amount);
    const p: Payment = { id, amount, state: 'created', authorizedAmount: 0, capturedAmount: 0, refundedAmount: 0 };
    this.payments.set(id, p);
    return { ...p };
  }

  get(id: string): Payment {
    return { ...this.payment(id) };
  }

  authorize(id: string): Payment {
    const p = this.expect(id, ['created'], 'authorize');
    p.state = 'authorized';
    p.authorizedAmount = p.amount;
    return { ...p };
  }

  /** L1: full capture. L2: a smaller amount; the rest of the hold is released. Only one capture. */
  capture(id: string, amount?: number): Payment {
    const p = this.expect(id, ['authorized'], 'capture');
    const amt = amount ?? p.authorizedAmount;
    checkAmount(amt);
    if (amt > p.authorizedAmount) throw new RangeError(`cannot capture ${amt}, only ${p.authorizedAmount} authorized`);
    p.state = 'captured';
    p.capturedAmount = amt;
    this.entries.push({ paymentId: id, type: 'capture', amount: amt });
    return { ...p };
  }

  /** L1: full refund. L2: partial refunds, many times, until everything captured is refunded. */
  refund(id: string, amount?: number, refundId?: string): Payment {
    const p = this.expect(id, ['captured', 'partially_refunded'], 'refund');
    const left = p.capturedAmount - p.refundedAmount;
    const amt = amount ?? left;
    checkAmount(amt);
    if (amt > left) throw new RangeError(`cannot refund ${amt}, only ${left} left`);
    const rid = refundId ?? `rf_${this.nextRefund++}`;
    if (this.refundIds.has(rid)) throw new Error(`refund ${rid} already exists`);
    this.refundIds.add(rid);
    p.refundedAmount += amt;
    p.state = p.refundedAmount === p.capturedAmount ? 'refunded' : 'partially_refunded';
    this.entries.push({ paymentId: id, type: 'refund', amount: amt, refundId: rid });
    return { ...p };
  }

  void(id: string): Payment {
    const p = this.expect(id, ['authorized'], 'void');
    p.state = 'voided';
    return { ...p };
  }

  fail(id: string): Payment {
    const p = this.expect(id, ['created', 'authorized'], 'fail');
    p.state = 'failed';
    return { ...p };
  }

  // ------------------------------------------------------------ L2: webhooks

  /**
   * Providers deliver webhooks at least once and in any order.
   * - Same eventId again → 'duplicate', nothing changes.
   * - An event that is stale for the current state (e.g. 'authorized' after we already captured) → 'ignored'.
   */
  handleWebhook(e: WebhookEvent): WebhookResult {
    if (this.seenEvents.has(e.eventId)) return 'duplicate';
    this.seenEvents.add(e.eventId);
    const p = this.payments.get(e.paymentId);
    if (!p) return 'ignored';

    switch (e.type) {
      case 'payment.authorized':
        if (p.state !== 'created') return 'ignored';
        this.authorize(p.id);
        return 'applied';
      case 'payment.captured': {
        if (p.state !== 'created' && p.state !== 'authorized') return 'ignored';
        const max = p.state === 'created' ? p.amount : p.authorizedAmount;
        if (e.amount !== undefined && (!Number.isInteger(e.amount) || e.amount <= 0 || e.amount > max)) return 'ignored';
        if (p.state === 'created') this.authorize(p.id); // the 'authorized' event hasn't arrived yet
        this.capture(p.id, e.amount);
        return 'applied';
      }
      case 'payment.failed':
        if (p.state !== 'created' && p.state !== 'authorized') return 'ignored';
        this.fail(p.id);
        return 'applied';
      case 'refund.succeeded': {
        // The same refund may already be known, because we started it through refund().
        if (e.refundId && this.refundIds.has(e.refundId)) return 'duplicate';
        if (p.state !== 'captured' && p.state !== 'partially_refunded') return 'ignored';
        const left = p.capturedAmount - p.refundedAmount;
        const amt = e.amount ?? left;
        if (!Number.isInteger(amt) || amt <= 0 || amt > left) return 'ignored';
        this.refund(p.id, amt, e.refundId);
        return 'applied';
      }
    }
  }

  // ------------------------------------------------------------ L3: ledger and reconciliation

  ledger(): LedgerEntry[] {
    return this.entries.map((e) => ({ ...e }));
  }

  /**
   * Compare our ledger with the provider's settlement report, summed per (paymentId, type).
   * Summing means several partial refunds on one payment still match one report total.
   */
  reconcile(report: ProviderRecord[]): ReconcileResult {
    const key = (id: string, type: string) => `${id}\u0000${type}`;
    const ours = new Map<string, number>();
    const theirs = new Map<string, number>();
    for (const e of this.entries) ours.set(key(e.paymentId, e.type), (ours.get(key(e.paymentId, e.type)) ?? 0) + e.amount);
    for (const r of report) theirs.set(key(r.paymentId, r.type), (theirs.get(key(r.paymentId, r.type)) ?? 0) + r.amount);

    let matched = 0;
    const discrepancies: Discrepancy[] = [];
    for (const k of new Set([...ours.keys(), ...theirs.keys()])) {
      const [paymentId, type] = k.split('\u0000') as [string, 'capture' | 'refund'];
      const ledgerAmount = ours.get(k) ?? 0;
      const reportAmount = theirs.get(k) ?? 0;
      if (!ours.has(k)) discrepancies.push({ paymentId, type, kind: 'missing_in_ledger', ledgerAmount, reportAmount });
      else if (!theirs.has(k)) discrepancies.push({ paymentId, type, kind: 'missing_in_report', ledgerAmount, reportAmount });
      else if (ledgerAmount !== reportAmount) discrepancies.push({ paymentId, type, kind: 'amount_mismatch', ledgerAmount, reportAmount });
      else matched++;
    }
    discrepancies.sort((a, b) => (a.paymentId < b.paymentId ? -1 : a.paymentId > b.paymentId ? 1 : a.type < b.type ? -1 : a.type > b.type ? 1 : 0));
    return { matched, discrepancies };
  }

  // ------------------------------------------------------------ internals

  private payment(id: string): Payment {
    const p = this.payments.get(id);
    if (!p) throw new Error(`unknown payment ${id}`);
    return p;
  }

  private expect(id: string, allowed: PaymentState[], action: string): Payment {
    const p = this.payment(id);
    if (!allowed.includes(p.state)) throw new InvalidTransitionError(`cannot ${action} a payment that is ${p.state}`);
    return p;
  }
}
