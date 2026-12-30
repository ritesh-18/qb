export type Notes = Record<number, number>; // denomination → count, e.g. { 2000: 1, 500: 1 }

export interface AccountInit {
  cardNumber: string;
  pin: string;
  balance: number; // rupees
  dailyLimit?: number; // L3, default 20,000
}

export type TransactionType = 'balance' | 'withdrawal' | 'withdrawal_failed' | 'pin_failed' | 'card_locked';
export type FailureReason = 'insufficient_funds' | 'daily_limit' | 'cash_unavailable';

export interface Transaction {
  type: TransactionType;
  at: number;
  amount?: number;
  reason?: FailureReason;
}

export interface ATMOptions {
  cash?: Notes;
  now?: () => number;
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

const MAX_PIN_ATTEMPTS = 3;
const DAY_MS = 86_400_000;

interface Account {
  cardNumber: string;
  pin: string;
  balance: number;
  dailyLimit: number;
  failedPins: number;
  locked: boolean;
  withdrawn: Map<number, number>; // UTC day number → amount withdrawn that day
  log: Transaction[];
}

/** The bank owns accounts. The ATM only talks to it. */
export class Bank {
  private readonly accounts = new Map<string, Account>();

  addAccount(a: AccountInit): void {
    if (this.accounts.has(a.cardNumber)) throw new Error(`card ${a.cardNumber} already exists`);
    this.accounts.set(a.cardNumber, {
      cardNumber: a.cardNumber,
      pin: a.pin,
      balance: a.balance,
      dailyLimit: a.dailyLimit ?? 20_000,
      failedPins: 0,
      locked: false,
      withdrawn: new Map(),
      log: [],
    });
  }

  balanceOf(cardNumber: string): number {
    return this.account(cardNumber).balance;
  }

  /** @internal used by the ATM */
  account(cardNumber: string): Account {
    const a = this.accounts.get(cardNumber);
    if (!a) throw new Error(`unknown card ${cardNumber}`);
    return a;
  }
}

/**
 * Fewest notes that make `amount` exactly, using at most the notes available.
 * Depth-first from the largest note, trying the most notes first, and pruning
 * any branch that can't beat the best answer found so far. Returns null if impossible.
 */
export function planNotes(amount: number, available: Notes): Notes | null {
  const denoms = Object.keys(available).map(Number).filter((d) => available[d]! > 0).sort((a, b) => b - a);
  let best: number[] | null = null;
  let bestCount = Infinity;
  const counts = new Array<number>(denoms.length).fill(0);

  const search = (i: number, left: number, used: number): void => {
    if (left === 0) {
      if (used < bestCount) {
        bestCount = used;
        best = [...counts];
      }
      return;
    }
    if (i === denoms.length || used >= bestCount) return;
    const d = denoms[i]!;
    // Even using only note d, we'd need at least ceil(left / d) more notes.
    if (used + Math.ceil(left / d) >= bestCount) return;
    for (let k = Math.min(available[d]!, Math.floor(left / d)); k >= 0; k--) {
      counts[i] = k;
      search(i + 1, left - k * d, used + k);
    }
    counts[i] = 0;
  };
  search(0, amount, 0);

  if (!best) return null;
  const plan: Notes = {};
  denoms.forEach((d, i) => {
    if (best![i]! > 0) plan[d] = best![i]!;
  });
  return plan;
}

export class ATM {
  private readonly bank: Bank;
  private readonly cash: Notes;
  private readonly now: () => number;
  private card: Account | null = null;
  private authenticated = false;

  constructor(bank: Bank, options: ATMOptions = {}) {
    this.bank = bank;
    this.cash = { ...(options.cash ?? { 2000: 100, 500: 100, 200: 100, 100: 100 }) };
    this.now = options.now ?? Date.now;
  }

  insertCard(cardNumber: string): void {
    if (this.card) throw new Error('a card is already inserted');
    const acc = this.bank.account(cardNumber);
    if (acc.locked) throw new CardLockedError('this card is locked');
    this.card = acc;
    this.authenticated = false;
  }

  enterPin(pin: string): boolean {
    const acc = this.card;
    if (!acc) throw new AuthError('no card inserted');
    if (pin === acc.pin) {
      acc.failedPins = 0;
      this.authenticated = true;
      return true;
    }
    acc.failedPins++;
    this.log(acc, { type: 'pin_failed' });
    if (acc.failedPins >= MAX_PIN_ATTEMPTS) {
      acc.locked = true;
      this.log(acc, { type: 'card_locked' });
      this.ejectCard(); // a real ATM would keep (capture) the card
      throw new CardLockedError('too many wrong PINs: card locked');
    }
    return false;
  }

  balance(): number {
    const acc = this.session();
    this.log(acc, { type: 'balance' });
    return acc.balance;
  }

  withdraw(amount: number): Notes {
    if (!Number.isInteger(amount) || amount <= 0 || amount % 100 !== 0) {
      throw new RangeError('amount must be a positive multiple of 100');
    }
    const acc = this.session();
    const today = Math.floor(this.now() / DAY_MS);
    const already = acc.withdrawn.get(today) ?? 0;

    // Check everything first; change nothing until all checks pass.
    if (already + amount > acc.dailyLimit) {
      this.log(acc, { type: 'withdrawal_failed', amount, reason: 'daily_limit' });
      throw new DailyLimitError(`daily limit ${acc.dailyLimit}, already withdrawn ${already}`);
    }
    if (amount > acc.balance) {
      this.log(acc, { type: 'withdrawal_failed', amount, reason: 'insufficient_funds' });
      throw new InsufficientFundsError('insufficient funds');
    }
    const plan = planNotes(amount, this.cash);
    if (!plan) {
      this.log(acc, { type: 'withdrawal_failed', amount, reason: 'cash_unavailable' });
      throw new CashUnavailableError(`this ATM cannot dispense ${amount} with the notes it has`);
    }

    acc.balance -= amount;
    acc.withdrawn.set(today, already + amount);
    for (const [d, n] of Object.entries(plan)) this.cash[Number(d)]! -= n;
    this.log(acc, { type: 'withdrawal', amount });
    return plan;
  }

  ejectCard(): void {
    this.card = null;
    this.authenticated = false;
  }

  // ------------------------------------------------------------ L2

  cashLeft(): Notes {
    return { ...this.cash };
  }

  totalCash(): number {
    return Object.entries(this.cash).reduce((s, [d, n]) => s + Number(d) * n, 0);
  }

  // ------------------------------------------------------------ L3

  transactions(cardNumber: string): Transaction[] {
    return this.bank.account(cardNumber).log.map((t) => ({ ...t }));
  }

  private session(): Account {
    if (!this.card || !this.authenticated) throw new AuthError('insert a card and enter the PIN first');
    return this.card;
  }

  private log(acc: Account, t: Omit<Transaction, 'at'>): void {
    acc.log.push({ at: this.now(), ...t });
  }
}
