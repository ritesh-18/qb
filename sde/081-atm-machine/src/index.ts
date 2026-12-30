// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Notes = Record<number, number>; // denomination → count, e.g. { 2000: 1, 500: 1 }

export interface AccountInit {
  cardNumber: string;
  pin: string;
  balance: number; // rupees
  dailyLimit?: number; // L3, default 20,000
}

// L3
export type TransactionType = 'balance' | 'withdrawal' | 'withdrawal_failed' | 'pin_failed' | 'card_locked';
export type FailureReason = 'insufficient_funds' | 'daily_limit' | 'cash_unavailable';

export interface Transaction {
  type: TransactionType;
  at: number;
  amount?: number;
  reason?: FailureReason;
}

export interface ATMOptions {
  cash?: Notes; // L2
  now?: () => number; // L3
}

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}
export class InsufficientFundsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InsufficientFundsError';
  }
}
export class CashUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CashUnavailableError';
  }
}
export class DailyLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DailyLimitError';
  }
}
export class CardLockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CardLockedError';
  }
}

export class Bank {
  constructor() {
    throw new Error('TODO: implement Bank');
  }

  addAccount(a: AccountInit): void {
    throw new Error('TODO');
  }

  balanceOf(cardNumber: string): number {
    throw new Error('TODO');
  }
}

// L2: fewest notes that make `amount` exactly from the notes available, or null.
export function planNotes(amount: number, available: Notes): Notes | null {
  throw new Error('TODO');
}

export class ATM {
  constructor(bank: Bank, options: ATMOptions = {}) {
    throw new Error('TODO: implement ATM');
  }

  insertCard(cardNumber: string): void {
    throw new Error('TODO');
  }

  enterPin(pin: string): boolean {
    throw new Error('TODO');
  }

  balance(): number {
    throw new Error('TODO');
  }

  withdraw(amount: number): Notes {
    throw new Error('TODO');
  }

  ejectCard(): void {
    throw new Error('TODO');
  }

  // L2
  cashLeft(): Notes {
    throw new Error('TODO');
  }

  totalCash(): number {
    throw new Error('TODO');
  }

  // L3
  transactions(cardNumber: string): Transaction[] {
    throw new Error('TODO');
  }
}
