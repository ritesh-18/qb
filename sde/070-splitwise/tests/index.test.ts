import { describe, it, expect } from 'vitest';
import { ExpenseLedger, toPaise, type Transfer } from '../src/index';

const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

function apply(balances: Record<string, number>, transfers: Transfer[]) {
  const b = { ...balances };
  for (const t of transfers) {
    b[t.from] = (b[t.from] ?? 0) + t.amount;
    b[t.to] = (b[t.to] ?? 0) - t.amount;
  }
  return Object.values(b).every((v) => v === 0);
}

describe('L1 · equal splits and balances', () => {
  it('splits equally and gives leftover paise to the first participants', () => {
    const l = new ExpenseLedger();
    const id = l.addExpense({ paidBy: 'asha', amount: 10_000, split: { type: 'equal', participants: ['asha', 'ravi', 'meera'] } });
    expect(id).toBe('E1');
    expect(l.shares(id)).toEqual({ asha: 3334, ravi: 3333, meera: 3333 });
    expect(l.balances()).toEqual({ asha: 6666, ravi: -3333, meera: -3333 });
  });

  it('the payer does not have to be a participant', () => {
    const l = new ExpenseLedger();
    l.addExpense({ paidBy: 'asha', amount: 500, split: { type: 'equal', participants: ['ravi', 'meera'] } });
    expect(l.balances()).toEqual({ asha: 500, ravi: -250, meera: -250 });
  });

  it('balances add up across expenses, always sum to zero, and drop zeros', () => {
    const l = new ExpenseLedger();
    l.addExpense({ paidBy: 'asha', amount: 1000, split: { type: 'equal', participants: ['asha', 'ravi'] } });
    l.addExpense({ paidBy: 'ravi', amount: 1000, split: { type: 'equal', participants: ['asha', 'ravi'] } });
    expect(l.balances()).toEqual({});
    l.addExpense({ paidBy: 'meera', amount: 701, split: { type: 'equal', participants: ['asha', 'ravi', 'meera'] } });
    expect(sum(l.balances())).toBe(0);
    expect(l.balances()).toEqual({ meera: 468, asha: -234, ravi: -234 });
  });

  it('rejects bad amounts and participant lists', () => {
    const l = new ExpenseLedger();
    const split = { type: 'equal' as const, participants: ['a'] };
    expect(() => l.addExpense({ paidBy: 'a', amount: 0, split })).toThrow(RangeError);
    expect(() => l.addExpense({ paidBy: 'a', amount: 10.5, split })).toThrow(RangeError);
    expect(() => l.addExpense({ paidBy: 'a', amount: 10, split: { type: 'equal', participants: [] } })).toThrow(RangeError);
    expect(() => l.addExpense({ paidBy: 'a', amount: 10, split: { type: 'equal', participants: ['b', 'b'] } })).toThrow(/duplicate/);
    expect(() => l.shares('E9')).toThrow(/unknown expense/);
  });
});

describe('L2 · exact and percentage splits, rounding, settling', () => {
  it('exact splits must add up to the amount', () => {
    const l = new ExpenseLedger();
    const id = l.addExpense({ paidBy: 'asha', amount: 1500, split: { type: 'exact', shares: { ravi: 1000, meera: 500 } } });
    expect(l.shares(id)).toEqual({ ravi: 1000, meera: 500 });
    expect(() => l.addExpense({ paidBy: 'asha', amount: 1500, split: { type: 'exact', shares: { ravi: 1000 } } })).toThrow(/sum/);
    expect(() => l.addExpense({ paidBy: 'asha', amount: 100, split: { type: 'exact', shares: { ravi: 150, meera: -50 } } })).toThrow(RangeError);
  });

  it('percentage splits use the largest remainder method', () => {
    const l = new ExpenseLedger();
    const id = l.addExpense({ paidBy: 'a', amount: 999, split: { type: 'percent', percents: { a: 50, b: 30, c: 20 } } });
    // raw: 499.5, 299.7, 199.8 → floors 499, 299, 199 → 2 paise left → c (0.8) and b (0.7)
    expect(l.shares(id)).toEqual({ a: 499, b: 300, c: 200 });
  });

  it('a third each always sums to the exact amount', () => {
    const l = new ExpenseLedger();
    const id = l.addExpense({ paidBy: 'a', amount: 100, split: { type: 'percent', percents: { a: 100 / 3, b: 100 / 3, c: 100 / 3 } } });
    expect(l.shares(id)).toEqual({ a: 34, b: 33, c: 33 });
  });

  it('percentages must add up to 100', () => {
    const l = new ExpenseLedger();
    expect(() => l.addExpense({ paidBy: 'a', amount: 100, split: { type: 'percent', percents: { a: 60, b: 30 } } })).toThrow(/100/);
  });

  it('toPaise avoids floating-point surprises', () => {
    expect(toPaise(12.34)).toBe(1234);
    expect(toPaise(0.1 + 0.2)).toBe(30);
    expect(toPaise(19.99)).toBe(1999); // 19.99 * 100 is 1998.9999999999998, so floor would be wrong
  });

  it('settling a debt moves balances towards zero', () => {
    const l = new ExpenseLedger();
    l.addExpense({ paidBy: 'asha', amount: 600, split: { type: 'equal', participants: ['ravi', 'meera'] } });
    l.settle('ravi', 'asha', 300);
    expect(l.balances()).toEqual({ asha: 300, meera: -300 });
    expect(() => l.settle('ravi', 'ravi', 1)).toThrow(/yourself/);
    expect(() => l.settle('ravi', 'asha', 0)).toThrow(RangeError);
  });
});

describe('L3 · simplifying debts and group ledgers', () => {
  it('collapses a chain of debts into one transfer', () => {
    const l = new ExpenseLedger();
    l.addExpense({ paidBy: 'a', amount: 100, split: { type: 'exact', shares: { b: 100 } } }); // b owes a
    l.addExpense({ paidBy: 'b', amount: 100, split: { type: 'exact', shares: { c: 100 } } }); // c owes b
    expect(l.simplify()).toEqual([{ from: 'c', to: 'a', amount: 100 }]);
  });

  it('matches the biggest debtor with the biggest creditor', () => {
    const l = new ExpenseLedger();
    l.addExpense({ paidBy: 'A', amount: 500, split: { type: 'exact', shares: { C: 500 } } });
    l.addExpense({ paidBy: 'B', amount: 300, split: { type: 'exact', shares: { C: 100, D: 200 } } });
    expect(l.balances()).toEqual({ A: 500, B: 300, C: -600, D: -200 });
    expect(l.simplify()).toEqual([
      { from: 'C', to: 'A', amount: 500 }, // C still owes 100, D owes 200
      { from: 'D', to: 'B', amount: 200 }, // D is now the biggest debtor
      { from: 'C', to: 'B', amount: 100 },
    ]);
  });

  it('always settles everything with at most n - 1 transfers', () => {
    const l = new ExpenseLedger();
    const people = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
    for (let i = 0; i < 12; i++) {
      l.addExpense({ paidBy: people[i % 6]!, amount: 997 + i * 113, split: { type: 'equal', participants: people.slice(0, 2 + (i % 5)) } });
    }
    const bal = l.balances();
    const transfers = l.simplify();
    expect(apply(bal, transfers)).toBe(true);
    expect(transfers.length).toBeLessThanOrEqual(Object.keys(bal).length - 1);
    expect(transfers.every((t) => t.amount > 0)).toBe(true);
  });

  it('keeps group ledgers separate', () => {
    const l = new ExpenseLedger();
    l.addExpense({ paidBy: 'asha', amount: 900, split: { type: 'equal', participants: ['asha', 'ravi', 'meera'] }, group: 'goa-trip' });
    l.addExpense({ paidBy: 'ravi', amount: 400, split: { type: 'equal', participants: ['asha', 'ravi'] }, group: 'flat' });
    expect(l.balances('goa-trip')).toEqual({ asha: 600, ravi: -300, meera: -300 });
    expect(l.balances('flat')).toEqual({ ravi: 200, asha: -200 });
    expect(l.balances()).toEqual({ asha: 400, ravi: -100, meera: -300 });
    l.settle('meera', 'asha', 300, 'goa-trip');
    expect(l.simplify('goa-trip')).toEqual([{ from: 'ravi', to: 'asha', amount: 300 }]);
  });

  it('nothing to settle gives no transfers', () => {
    const l = new ExpenseLedger();
    expect(l.simplify()).toEqual([]);
    expect(l.balances('unknown-group')).toEqual({});
  });
});
