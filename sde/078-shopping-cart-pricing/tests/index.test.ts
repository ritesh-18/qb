import { describe, it, expect } from 'vitest';
import { Cart, priceCart, type CartLine, type Promotion } from '../src/index';

// All money is in paise. ₹1 = 100.
const phone: CartLine = { sku: 'phone', name: 'Phone', unitPrice: 1_000_000, qty: 1, category: 'electronics', taxRate: 0.18 };
const book: CartLine = { sku: 'book', name: 'Book', unitPrice: 49_900, qty: 2, category: 'books' };
const soap: CartLine = { sku: 'soap', name: 'Soap', unitPrice: 4_000, qty: 7, category: 'grocery', taxRate: 0.05 };

describe('L1 · cart totals with tax', () => {
  it('adds lines and totals them with per-line tax', () => {
    const c = new Cart();
    c.add(phone);
    c.add(book);
    expect(c.totals()).toEqual({
      subtotal: 1_099_800,
      discount: 0,
      tax: 180_000, // 18% on the phone, books are 0%
      total: 1_279_800,
      applied: [],
      rejected: [],
    });
  });

  it('merges the same SKU, updates and removes lines', () => {
    const c = new Cart();
    c.add(book);
    c.add({ ...book, qty: 1 });
    expect(c.lines()).toEqual([{ ...book, qty: 3 }]);
    c.setQty('book', 1);
    expect(c.totals().subtotal).toBe(49_900);
    c.setQty('book', 0);
    expect(c.lines()).toEqual([]);
    expect(c.remove('book')).toBe(false);
    expect(() => c.setQty('ghost', 1)).toThrow(/not in the cart/);
  });

  it('rounds tax per line, not on the cart total', () => {
    const c = new Cart();
    c.add({ sku: 'a', name: 'A', unitPrice: 333, qty: 1, taxRate: 0.05 }); // 16.65 → 17
    c.add({ sku: 'b', name: 'B', unitPrice: 333, qty: 1, taxRate: 0.05 }); // 16.65 → 17
    expect(c.totals().tax).toBe(34);
    expect(c.totals().total).toBe(700);
  });

  it('validates lines and returns copies', () => {
    const c = new Cart();
    expect(() => c.add({ ...book, unitPrice: -1 })).toThrow(RangeError);
    expect(() => c.add({ ...book, unitPrice: 10.5 })).toThrow(RangeError);
    expect(() => c.add({ ...book, qty: 0 })).toThrow(RangeError);
    expect(() => c.add({ ...book, taxRate: 1.5 })).toThrow(RangeError);
    c.add(book);
    expect(() => c.setQty('book', -2)).toThrow(RangeError);
    c.lines()[0]!.qty = 50;
    expect(c.lines()[0]!.qty).toBe(2);
  });

  it('an empty cart costs nothing', () => {
    expect(new Cart().totals()).toMatchObject({ subtotal: 0, tax: 0, total: 0 });
  });
});

describe('L2 · promotions', () => {
  it('percentage off a category, with tax on the discounted price', () => {
    const r = priceCart([phone, book], [{ id: 'ELEC10', type: 'percent', percent: 10, category: 'electronics' }]);
    expect(r.discount).toBe(100_000);
    expect(r.tax).toBe(162_000); // 18% of 900,000
    expect(r.total).toBe(1_099_800 - 100_000 + 162_000);
    expect(r.applied).toEqual([{ promoId: 'ELEC10', amount: 100_000, description: '10% off electronics' }]);
  });

  it('buy X get Y free counts complete groups only', () => {
    const p: Promotion = { id: 'SOAP3', type: 'bxgy', sku: 'soap', buy: 2, get: 1 };
    const r = priceCart([soap], [p]); // 7 soaps → 2 full groups of 3 → 2 free
    expect(r.applied).toEqual([{ promoId: 'SOAP3', amount: 8_000, description: 'Buy 2 get 1 free on soap' }]);
    const few = priceCart([{ ...soap, qty: 2 }], [p]);
    expect(few.applied).toEqual([]);
    expect(few.rejected).toEqual([{ promoId: 'SOAP3', reason: 'not_applicable' }]);
  });

  it('threshold discounts use the subtotal and come off after tax', () => {
    const p: Promotion = { id: 'FLAT500', type: 'threshold', minSubtotal: 500_000, amountOff: 50_000 };
    const r = priceCart([phone], [p]);
    expect(r).toMatchObject({ subtotal: 1_000_000, tax: 180_000, discount: 50_000, total: 1_130_000 });
    expect(r.applied[0]!.description).toBe('50000 off orders of 500000 or more');
    expect(priceCart([book], [p]).rejected).toEqual([{ promoId: 'FLAT500', reason: 'not_applicable' }]);
  });

  it('several promotions apply together and are listed in the order given', () => {
    const r = priceCart(
      [phone, soap],
      [
        { id: 'SOAP3', type: 'bxgy', sku: 'soap', buy: 2, get: 1 },
        { id: 'ALL5', type: 'percent', percent: 5 },
      ],
    );
    expect(r.applied.map((a) => [a.promoId, a.amount])).toEqual([
      ['SOAP3', 8_000],
      ['ALL5', 50_000 + 1_400], // 5% of each original line: 1,000,000 and 28,000
    ]);
    expect(r.discount).toBe(59_400);
  });

  it('a line never goes below zero, and neither does the total', () => {
    const free: Promotion = { id: 'FREE', type: 'percent', percent: 100, category: 'books' };
    const r = priceCart([book], [free, { id: 'BIG', type: 'threshold', minSubtotal: 0, amountOff: 10_000_000 }]);
    expect(r.total).toBe(0);
    expect(r.applied.find((a) => a.promoId === 'FREE')!.amount).toBe(99_800);
    // BIG applies to an order that is already free, so it adds nothing and isn't used.
    expect(r.rejected).toEqual([{ promoId: 'BIG', reason: 'not_best' }]);
  });
});

describe('L3 · stacking rules and the best combination', () => {
  const cart = [phone, book]; // subtotal 1,099,800

  it('an exclusive promotion is used alone, and only if it beats the combination', () => {
    const promos: Promotion[] = [
      { id: 'MEGA', type: 'percent', percent: 15, exclusive: true }, // 164,970 alone
      { id: 'ELEC10', type: 'percent', percent: 10, category: 'electronics' }, // 100,000
      { id: 'FLAT', type: 'threshold', minSubtotal: 1_000_000, amountOff: 50_000 }, // 50,000
    ];
    const r = priceCart(cart, promos);
    expect(r.applied.map((a) => a.promoId)).toEqual(['MEGA']);
    expect(r.discount).toBe(164_970);
    expect(r.rejected).toEqual([
      { promoId: 'ELEC10', reason: 'not_best' },
      { promoId: 'FLAT', reason: 'not_best' },
    ]);

    const weaker = priceCart(cart, [{ ...promos[0]!, percent: 12 } as Promotion, promos[1]!, promos[2]!]); // 131,976 < 150,000
    expect(weaker.applied.map((a) => a.promoId)).toEqual(['ELEC10', 'FLAT']);
  });

  it('only one promotion per group, the most valuable one', () => {
    const r = priceCart(cart, [
      { id: 'BANK5', type: 'percent', percent: 5, group: 'bank' },
      { id: 'BANK8', type: 'percent', percent: 8, group: 'bank' },
      { id: 'BOOKS20', type: 'percent', percent: 20, category: 'books' },
    ]);
    expect(r.applied.map((a) => a.promoId)).toEqual(['BANK8', 'BOOKS20']);
    expect(r.rejected).toEqual([{ promoId: 'BANK5', reason: 'not_best' }]);
  });

  it('finds the best set even when greedy order would pick wrong', () => {
    // Greedy "biggest single promo first" takes BIG (exclusive) and stops.
    // A + B together are worth more.
    const r = priceCart(cart, [
      { id: 'BIG', type: 'threshold', minSubtotal: 0, amountOff: 120_000, exclusive: true },
      { id: 'A', type: 'threshold', minSubtotal: 0, amountOff: 70_000 },
      { id: 'B', type: 'threshold', minSubtotal: 0, amountOff: 60_000 },
    ]);
    expect(r.applied.map((a) => a.promoId)).toEqual(['A', 'B']);
    expect(r.discount).toBe(130_000);
  });

  it('ties go to fewer promotions, then to the ones listed first', () => {
    const r = priceCart(cart, [
      { id: 'X', type: 'threshold', minSubtotal: 0, amountOff: 30_000 },
      { id: 'Y', type: 'threshold', minSubtotal: 0, amountOff: 30_000 },
      { id: 'XY', type: 'threshold', minSubtotal: 0, amountOff: 60_000, group: 'g' },
      { id: 'Z', type: 'threshold', minSubtotal: 0, amountOff: 60_000, group: 'g' },
    ]);
    // X+Y+XY = 120,000 is the max. With group 'g' only one of XY/Z: XY is listed first.
    expect(r.applied.map((a) => a.promoId)).toEqual(['X', 'Y', 'XY']);
    const one = priceCart(cart, [
      { id: 'P', type: 'threshold', minSubtotal: 0, amountOff: 30_000, group: 'g' },
      { id: 'Q', type: 'threshold', minSubtotal: 0, amountOff: 30_000, group: 'g' },
    ]);
    expect(one.applied.map((a) => a.promoId)).toEqual(['P']);
  });

  it('rejects invalid promotion lists', () => {
    const many = Array.from({ length: 16 }, (_, i): Promotion => ({ id: `p${i}`, type: 'threshold', minSubtotal: 0, amountOff: 1 }));
    expect(() => priceCart(cart, many)).toThrow(RangeError);
    const dup: Promotion = { id: 'D', type: 'percent', percent: 5 };
    expect(() => priceCart(cart, [dup, dup])).toThrow(RangeError);
    expect(() => priceCart(cart, [{ id: 'bad', type: 'percent', percent: 120 }])).toThrow(RangeError);
    expect(() => priceCart(cart, [{ id: 'bad', type: 'bxgy', sku: 'book', buy: 0, get: 1 }])).toThrow(RangeError);
  });
});
