// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type PaymentState = 'created' | 'authorized' | 'captured' | 'partially_refunded' | 'refunded' | 'voided' | 'failed';

export interface Payment {
  id: string;
  amount: number; // paise
  state: PaymentState;
  authorizedAmount: number;
  capturedAmount: number;
  refundedAmount: number;
}

// L2
export type WebhookType = 'payment.authorized' | 'payment.captured' | 'payment.failed' | 'refund.succeeded';

export interface WebhookEvent {
  eventId: string;
  type: WebhookType;
  paymentId: string;
  amount?: number;
  refundId?: string;
}

export type WebhookResult = 'applied' | 'duplicate' | 'ignored';

// L3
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

export class PaymentProcessor {
  constructor() {
    throw new Error('TODO: implement PaymentProcessor');
  }

  create(id: string, amount: number): Payment {
    throw new Error('TODO');
  }

  get(id: string): Payment {
    throw new Error('TODO');
  }

  authorize(id: string): Payment {
    throw new Error('TODO');
  }

  // `amount` is L2 (partial capture)
  capture(id: string, amount?: number): Payment {
    throw new Error('TODO');
  }

  // `amount` and `refundId` are L2 (partial refunds)
  refund(id: string, amount?: number, refundId?: string): Payment {
    throw new Error('TODO');
  }

  void(id: string): Payment {
    throw new Error('TODO');
  }

  fail(id: string): Payment {
    throw new Error('TODO');
  }

  // L2
  handleWebhook(e: WebhookEvent): WebhookResult {
    throw new Error('TODO');
  }

  // L3
  ledger(): LedgerEntry[] {
    throw new Error('TODO');
  }

  reconcile(report: ProviderRecord[]): ReconcileResult {
    throw new Error('TODO');
  }
}
