// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Tier = 'basic' | 'premium';

export interface Book {
  isbn: string;
  title: string;
  author: string;
}

export interface Loan {
  copyId: string;
  isbn: string;
  memberId: string;
  borrowedAt: number;
  dueAt: number;
}

export interface ReturnResult {
  fine: number;
  reservedFor?: string; // L2: member at the head of the holds queue
}

// L3
export interface OverdueRow {
  memberId: string;
  copyId: string;
  title: string;
  daysOverdue: number;
}

export interface LibraryOptions {
  now?: () => number;
  loanDays?: number; // default 14
  finePerDay?: number; // default 10
  limits?: Record<Tier, number>; // L3, default { basic: 2, premium: 5 }
}

export class NotAvailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotAvailableError';
  }
}

// L3
export class LimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LimitError';
  }
}

export const DAY = 86_400_000;

export class Library {
  constructor(opts: LibraryOptions = {}) {
    throw new Error('TODO: implement Library');
  }

  addBook(book: Book): void {
    throw new Error('TODO');
  }

  addCopy(isbn: string): string {
    throw new Error('TODO');
  }

  addMember(id: string, tier: Tier = 'basic'): void {
    throw new Error('TODO');
  }

  borrow(memberId: string, isbn: string): Loan {
    throw new Error('TODO');
  }

  returnCopy(copyId: string): ReturnResult {
    throw new Error('TODO');
  }

  available(isbn: string): number {
    throw new Error('TODO');
  }

  loansOf(memberId: string): Loan[] {
    throw new Error('TODO');
  }

  // L2
  placeHold(memberId: string, isbn: string): number {
    throw new Error('TODO');
  }

  holdsFor(isbn: string): string[] {
    throw new Error('TODO');
  }

  finesOwed(memberId: string): number {
    throw new Error('TODO');
  }

  payFine(memberId: string, amount: number): number {
    throw new Error('TODO');
  }

  // L3
  search(query: { title?: string; author?: string }): Book[] {
    throw new Error('TODO');
  }

  overdueReport(): OverdueRow[] {
    throw new Error('TODO');
  }
}
