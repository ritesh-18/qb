import { type Paise, MoneyError } from './money';

export type AccountType = 'customer' | 'merchant' | 'platform' | 'external';
export type EntryKind = 'topup' | 'charge' | 'refund' | 'transfer' | 'adjustment';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  /** Customers may not go below zero. Merchants, the platform and external accounts may. */
  allowNegative: boolean;
}

export interface Entry {
  id: string;
  seq: number;
  txnId: string;
  accountId: string;
  kind: EntryKind;
  /** Positive = money in, negative = money out. */
  amount: Paise;
  /** When the money actually moved. Bank settlement files can arrive days late, so this can be in the past. */
  effectiveAt: number;
  /** When we recorded it. */
  postedAt: number;
  memo?: string;
}

export interface Leg {
  accountId: string;
  amount: Paise;
}

export interface StatementLine {
  entryId: string;
  effectiveAt: number;
  kind: EntryKind;
  amount: Paise;
  balance: Paise;
  memo?: string;
}

export interface Statement {
  accountId: string;
  opening: Paise;
  closing: Paise;
  lines: StatementLine[];
}

export class LedgerError extends Error {
  override name = 'LedgerError';
}

export class InsufficientFundsError extends LedgerError {
  override name = 'InsufficientFundsError';
}

/**
 * Double-entry ledger. Every transaction is a set of legs that sum to zero,
 * so money is never created or destroyed, only moved between accounts.
 */
export class Ledger {
  private readonly accounts = new Map<string, Account>();
  private readonly entries: Entry[] = [];
  private seq = 0;

  constructor(private readonly now: () => number = Date.now) {}

  openAccount(id: string, name: string, type: AccountType): Account {
    if (this.accounts.has(id)) throw new LedgerError(`account ${id} already exists`);
    const account: Account = { id, name, type, allowNegative: type !== 'customer' };
    this.accounts.set(id, account);
    return account;
  }

  getAccount(id: string): Account {
    const account = this.accounts.get(id);
    if (!account) throw new LedgerError(`unknown account ${id}`);
    return account;
  }

  post(
    txnId: string,
    kind: EntryKind,
    legs: Leg[],
    opts: { effectiveAt?: number; memo?: string } = {},
  ): Entry[] {
    if (legs.length < 2) throw new LedgerError('a transaction needs at least two legs');
    const total = legs.reduce((sum, leg) => sum + leg.amount, 0);
    if (total !== 0) throw new LedgerError(`transaction ${txnId} is unbalanced by ${total}`);
    if (legs.some((leg) => !Number.isSafeInteger(leg.amount))) {
      throw new MoneyError(`transaction ${txnId} has a non-integer leg`);
    }

    for (const leg of legs) {
      const account = this.getAccount(leg.accountId);
      if (leg.amount < 0 && !account.allowNegative) {
        const balance = this.balanceOf(account.id);
        if (balance + leg.amount < 0) {
          throw new InsufficientFundsError(
            `account ${account.id} has ${balance} paise, needs ${-leg.amount}`,
          );
        }
      }
    }

    const postedAt = this.now();
    const effectiveAt = opts.effectiveAt ?? postedAt;
    const created = legs.map((leg, i): Entry => {
      const entry: Entry = {
        id: `${txnId}:${i}`,
        seq: ++this.seq,
        txnId,
        accountId: leg.accountId,
        kind,
        amount: leg.amount,
        effectiveAt,
        postedAt,
      };
      if (opts.memo !== undefined) entry.memo = opts.memo;
      return entry;
    });
    this.entries.push(...created);
    return created;
  }

  balanceOf(accountId: string): Paise {
    this.getAccount(accountId);
    let total = 0;
    for (const e of this.entries) if (e.accountId === accountId) total += e.amount;
    return total;
  }

  /** Balance including everything effective at or before `asOf`. */
  balanceAt(accountId: string, asOf: number): Paise {
    let total = 0;
    for (const e of this.entriesFor(accountId)) {
      if (e.effectiveAt > asOf) break;
      total += e.amount;
    }
    return total;
  }

  statement(accountId: string, from: number, to: number): Statement {
    const opening = this.balanceAt(accountId, from - 1);
    let balance = opening;
    const lines: StatementLine[] = [];
    for (const e of this.entriesFor(accountId)) {
      if (e.effectiveAt < from || e.effectiveAt > to) continue;
      balance += e.amount;
      const line: StatementLine = {
        entryId: e.id,
        effectiveAt: e.effectiveAt,
        kind: e.kind,
        amount: e.amount,
        balance,
      };
      if (e.memo !== undefined) line.memo = e.memo;
      lines.push(line);
    }
    return { accountId, opening, closing: balance, lines };
  }

  /** Entries for one account in the order the money moved (effective time, then posting order). */
  entriesFor(accountId: string): Entry[] {
    this.getAccount(accountId);
    return this.entries
      .filter((e) => e.accountId === accountId)
      .sort((a, b) => a.effectiveAt - b.effectiveAt || a.seq - b.seq);
  }
}
