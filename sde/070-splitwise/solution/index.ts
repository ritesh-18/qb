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

export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

/** Rupees (possibly with float noise) to integer paise. */
export function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

interface Entry {
  group: string | undefined;
  deltas: Map<string, number>;
}

export class ExpenseLedger {
  private readonly entries: Entry[] = [];
  private readonly shareById = new Map<string, Record<string, number>>();
  private nextId = 1;

  addExpense(input: ExpenseInput): string {
    const { paidBy, amount, split, group } = input;
    if (!Number.isInteger(amount) || amount <= 0) throw new RangeError('amount must be a positive integer (paise)');
    const shares = computeShares(amount, split);
    const deltas = new Map<string, number>();
    add(deltas, paidBy, amount);
    for (const [user, share] of Object.entries(shares)) add(deltas, user, -share);
    this.entries.push({ group, deltas });
    const id = `E${this.nextId++}`;
    this.shareById.set(id, shares);
    return id;
  }

  shares(expenseId: string): Record<string, number> {
    const s = this.shareById.get(expenseId);
    if (!s) throw new Error(`unknown expense ${expenseId}`);
    return { ...s };
  }

  /** `from` pays `to` back in real life; record it so balances move towards zero. */
  settle(from: string, to: string, amount: number, group?: string): void {
    if (!Number.isInteger(amount) || amount <= 0) throw new RangeError('amount must be a positive integer (paise)');
    if (from === to) throw new Error('cannot settle with yourself');
    const deltas = new Map<string, number>();
    add(deltas, from, amount);
    add(deltas, to, -amount);
    this.entries.push({ group, deltas });
  }

  /** Net balance per user in paise: positive = is owed money, negative = owes. Zero balances are left out. */
  balances(group?: string): Record<string, number> {
    const totals = new Map<string, number>();
    for (const e of this.entries) {
      if (group !== undefined && e.group !== group) continue;
      for (const [user, d] of e.deltas) add(totals, user, d);
    }
    const result: Record<string, number> = {};
    for (const [user, v] of totals) if (v !== 0) result[user] = v;
    return result;
  }

  /**
   * Greedy settlement: repeatedly match the biggest debtor with the biggest creditor.
   * Uses at most (people with a non-zero balance - 1) transfers. Finding the true minimum is NP-hard.
   */
  simplify(group?: string): Transfer[] {
    const bal = this.balances(group);
    const debtors = Object.entries(bal).filter(([, v]) => v < 0).map(([u, v]) => ({ user: u, left: -v }));
    const creditors = Object.entries(bal).filter(([, v]) => v > 0).map(([u, v]) => ({ user: u, left: v }));
    const biggest = (list: { user: string; left: number }[]) =>
      list.filter((x) => x.left > 0).sort((a, b) => b.left - a.left || a.user.localeCompare(b.user))[0];

    const transfers: Transfer[] = [];
    for (;;) {
      const d = biggest(debtors);
      const c = biggest(creditors);
      if (!d || !c) break;
      const amount = Math.min(d.left, c.left);
      transfers.push({ from: d.user, to: c.user, amount });
      d.left -= amount;
      c.left -= amount;
    }
    return transfers;
  }
}

function add(map: Map<string, number>, key: string, value: number): void {
  map.set(key, (map.get(key) ?? 0) + value);
}

function computeShares(amount: number, split: Split): Record<string, number> {
  switch (split.type) {
    case 'equal': {
      const people = split.participants;
      if (people.length === 0) throw new RangeError('no participants');
      if (new Set(people).size !== people.length) throw new Error('duplicate participant');
      const base = Math.floor(amount / people.length);
      const extra = amount - base * people.length; // leftover paise, one each to the first people
      return Object.fromEntries(people.map((p, i) => [p, base + (i < extra ? 1 : 0)]));
    }
    case 'exact': {
      const entries = Object.entries(split.shares);
      if (entries.length === 0) throw new RangeError('no participants');
      for (const [, v] of entries) {
        if (!Number.isInteger(v) || v < 0) throw new RangeError('shares must be non-negative integers (paise)');
      }
      const sum = entries.reduce((s, [, v]) => s + v, 0);
      if (sum !== amount) throw new Error(`exact shares sum to ${sum}, expected ${amount}`);
      return { ...split.shares };
    }
    case 'percent': {
      const entries = Object.entries(split.percents);
      if (entries.length === 0) throw new RangeError('no participants');
      if (entries.some(([, p]) => p < 0)) throw new RangeError('percentages must be >= 0');
      const total = entries.reduce((s, [, p]) => s + p, 0);
      if (Math.abs(total - 100) > 1e-9) throw new Error(`percentages sum to ${total}, expected 100`);
      // Largest remainder method: floor everyone, then hand out the leftover paise
      // to the biggest fractional parts (ties: earlier participant first).
      const rows = entries.map(([user, p], index) => {
        const raw = (amount * p) / 100;
        const base = Math.floor(raw + 1e-9);
        return { user, index, base, frac: raw - base };
      });
      let leftover = amount - rows.reduce((s, r) => s + r.base, 0);
      for (const r of [...rows].sort((a, b) => b.frac - a.frac || a.index - b.index)) {
        if (leftover === 0) break;
        r.base++;
        leftover--;
      }
      return Object.fromEntries(rows.map((r) => [r.user, r.base]));
    }
  }
}
