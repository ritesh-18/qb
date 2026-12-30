import type { Paise } from './plans';

export interface InvoiceLine {
  description: string;
  amount: Paise;
}

export interface Invoice {
  id: string;
  customerId: string;
  subscriptionId: string;
  issuedAt: number;
  lines: InvoiceLine[];
  subtotal: Paise;
  creditApplied: Paise;
  total: Paise;
}

export function buildInvoice(
  id: string,
  customerId: string,
  subscriptionId: string,
  issuedAt: number,
  lines: InvoiceLine[],
): Invoice {
  const subtotal = lines.reduce((sum, l) => sum + l.amount, 0);
  return { id, customerId, subscriptionId, issuedAt, lines, subtotal, creditApplied: 0, total: subtotal };
}

/**
 * Uses the customer's account credit to pay as much of the invoice as possible.
 * Returns the updated invoice and how much credit the customer has left.
 */
export function applyCredit(invoice: Invoice, available: Paise): { invoice: Invoice; creditLeft: Paise } {
  const applied = Math.min(available, Math.max(invoice.total, 0));
  return {
    invoice: { ...invoice, creditApplied: invoice.creditApplied + applied, total: invoice.total - applied },
    creditLeft: available - applied,
  };
}

export function renderInvoice(inv: Invoice): string {
  const rupees = (p: Paise) => `₹${(p / 100).toFixed(2)}`;
  const rows = inv.lines.map((l) => `  ${l.description.padEnd(44)} ${rupees(l.amount).padStart(12)}`);
  return [
    `Invoice ${inv.id}`,
    ...rows,
    `  ${'Subtotal'.padEnd(44)} ${rupees(inv.subtotal).padStart(12)}`,
    `  ${'Account credit'.padEnd(44)} ${rupees(-inv.creditApplied).padStart(12)}`,
    `  ${'Total due'.padEnd(44)} ${rupees(inv.total).padStart(12)}`,
  ].join('\n');
}
