import { describe, it, expect } from 'vitest';
import {
  VendingMachine,
  makeChange,
  InvalidStateError,
  ChangeError,
  OutOfStockError,
  type Product,
} from '../src/index';

const products = (): Product[] => [
  { code: 'A1', name: 'Parle-G', price: 10, stock: 2 },
  { code: 'B2', name: 'Frooti', price: 15, stock: 1 },
  { code: 'C3', name: 'Eclairs', price: 4, stock: 5 },
];

describe('L1 · select, insert, dispense', () => {
  it('walks through idle → collecting → ready → idle', () => {
    const m = new VendingMachine({ products: products() });
    expect(m.state).toBe('idle');
    m.select('A1');
    expect(m.state).toBe('collecting');
    m.insert(5);
    expect(m.state).toBe('collecting');
    expect(m.balance).toBe(5);
    m.insert(5);
    expect(m.state).toBe('ready');
    expect(m.dispense()).toEqual({ code: 'A1', name: 'Parle-G', change: [] });
    expect(m.state).toBe('idle');
    expect(m.balance).toBe(0);
    expect(m.stock('A1')).toBe(1);
  });

  it('gives change, largest coins first', () => {
    const m = new VendingMachine({ products: products() });
    m.select('C3');
    m.insert(10);
    m.insert(10);
    expect(m.dispense().change).toEqual([10, 5, 1]);
  });

  it('rejects actions in the wrong state', () => {
    const m = new VendingMachine({ products: products() });
    expect(() => m.insert(5)).toThrow(InvalidStateError);
    expect(() => m.dispense()).toThrow(InvalidStateError);
    m.select('A1');
    expect(() => m.select('B2')).toThrow(InvalidStateError);
    expect(() => m.dispense()).toThrow(InvalidStateError);
  });

  it('rejects unknown products and coins', () => {
    const m = new VendingMachine({ products: products() });
    expect(() => m.select('Z9')).toThrow(/unknown product/);
    m.select('A1');
    expect(() => m.insert(3)).toThrow(RangeError);
    expect(m.balance).toBe(0);
  });

  it('accepts overpaying while ready', () => {
    const m = new VendingMachine({ products: products() });
    m.select('C3');
    m.insert(5);
    m.insert(2);
    expect(m.state).toBe('ready');
    expect(m.dispense().change).toEqual([2, 1]);
  });
});

describe('L2 · change with a limited coin box', () => {
  it('makeChange finds the fewest coins where greedy fails', () => {
    expect(makeChange(6, [1, 3, 4])).toEqual([3, 3]); // greedy: 4 + 1 + 1
    expect(makeChange(0, [1, 2, 5])).toEqual([]);
    expect(makeChange(18, [1, 2, 5, 10])).toEqual([10, 5, 2, 1]);
  });

  it('makeChange respects coin counts', () => {
    // Greedy takes the 5 and is stuck with 1 left. The right answer is 2 + 2 + 2.
    expect(makeChange(6, [1, 2, 5, 10], { 5: 1, 2: 3 })).toEqual([2, 2, 2]);
    expect(makeChange(6, [1, 2, 5, 10], { 5: 1, 2: 2 })).toBeNull();
    expect(makeChange(3, [2], {})).toBeNull();
  });

  it('the machine pays change from its coin box and keeps inserted coins', () => {
    const m = new VendingMachine({ products: products(), coins: { 5: 1, 2: 3 } });
    m.select('C3');
    m.insert(10);
    expect(m.dispense().change).toEqual([2, 2, 2]);
    expect(m.coinInventory()).toEqual({ 1: 0, 2: 0, 5: 1, 10: 1 });
  });

  it('throws ChangeError and stays ready when change is impossible', () => {
    const m = new VendingMachine({ products: products(), coins: {} });
    m.select('C3');
    m.insert(5);
    expect(() => m.dispense()).toThrow(ChangeError);
    expect(m.state).toBe('ready');
    expect(m.stock('C3')).toBe(5);
  });

  it('an exact payment needs no coins from the box', () => {
    const m = new VendingMachine({ products: products(), coins: {} });
    m.select('A1');
    m.insert(10);
    expect(m.dispense().change).toEqual([]);
    expect(m.coinInventory()).toEqual({ 1: 0, 2: 0, 5: 0, 10: 1 });
  });

  it('unlimited machines report no coin inventory', () => {
    const m = new VendingMachine({ products: products() });
    expect(m.coinInventory()).toBeNull();
  });
});

describe('L3 · refunds, stock, admin, audit', () => {
  it('cancel refunds exactly the inserted coins', () => {
    const m = new VendingMachine({ products: products(), coins: { 5: 0 } });
    m.select('B2');
    m.insert(10);
    m.insert(2);
    expect(m.cancel()).toEqual([10, 2]);
    expect(m.state).toBe('idle');
    expect(m.coinInventory()).toEqual({ 1: 0, 2: 0, 5: 0, 10: 0 });
    expect(() => m.cancel()).toThrow(InvalidStateError);
  });

  it('a ChangeError can be followed by a refund', () => {
    const m = new VendingMachine({ products: products(), coins: {} });
    m.select('C3');
    m.insert(5);
    expect(() => m.dispense()).toThrow(ChangeError);
    expect(m.cancel()).toEqual([5]);
  });

  it('refuses out-of-stock products until an admin restocks', () => {
    const m = new VendingMachine({ products: products(), adminPin: '4321' });
    m.select('B2');
    m.insert(10);
    m.insert(5);
    m.dispense();
    expect(() => m.select('B2')).toThrow(OutOfStockError);
    expect(() => m.restock('B2', 5, '0000')).toThrow(/unauthorized/);
    expect(() => m.restock('B2', 0, '4321')).toThrow(RangeError);
    m.restock('B2', 5, '4321');
    expect(m.stock('B2')).toBe(5);
    m.select('B2');
    expect(m.state).toBe('collecting');
  });

  it('restock is only allowed while idle', () => {
    const m = new VendingMachine({ products: products() });
    m.select('A1');
    expect(() => m.restock('A1', 1, '0000')).toThrow(InvalidStateError);
  });

  it('keeps an audit log of every action, including failures', () => {
    const m = new VendingMachine({ products: products() });
    m.select('C3');
    m.insert(5);
    try {
      m.insert(3);
    } catch {
      /* logged */
    }
    m.dispense();
    m.restock('C3', 2, '0000');
    const log = m.audit();
    expect(log.map((e) => e.action)).toEqual(['select', 'insert', 'error', 'dispense', 'restock']);
    expect(log.map((e) => e.seq)).toEqual([1, 2, 3, 4, 5]);
    expect(log[0]!.detail).toContain('C3');
  });
});
