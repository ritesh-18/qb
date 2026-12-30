// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Split =
  | { type: 'equal'; participants: string[] }
  | { type: 'exact'; shares: Record<string, number> } // L2
  | { type: 'percent'; percents: Record<string, number> }; // L2

export interface ExpenseInput {
  paidBy: string;
  amount: number; // paise, a positive integer
  split: Split;
  group?: string; // L3
}

// L3
export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

// L2: rupees (possibly with float noise) to integer paise.
export function toPaise(rupees: number): number {
  throw new Error('TODO');
}

export class ExpenseLedger {
  addExpense(input: ExpenseInput): string {
    throw new Error('TODO');
  }

  shares(expenseId: string): Record<string, number> {
    throw new Error('TODO');
  }

  /** Net balance per user in paise: positive = is owed money, negative = owes. Zero balances are left out. */
  balances(group?: string): Record<string, number> {
    throw new Error('TODO');
  }

  // L2
  settle(from: string, to: string, amount: number, group?: string): void {
    throw new Error('TODO');
  }

  // L3
  simplify(group?: string): Transfer[] {
    throw new Error('TODO');
  }
}
