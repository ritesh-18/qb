import { describe, it, expect } from 'vitest';
import { extractEntities, normalizeDate, parseAmount, highlight, type Entity } from '../src/index';

const simple = (es: Entity[]) => es.map((e) => [e.type, e.text]);

describe('L1 · find dates, amounts and emails', () => {
  it('finds each type with exact spans', () => {
    const text = 'Invoice sent to priya.k@example.co.in on 2024-03-15 for ₹1,50,000.';
    const es = extractEntities(text);
    expect(simple(es)).toEqual([
      ['email', 'priya.k@example.co.in'],
      ['date', '2024-03-15'],
      ['amount', '₹1,50,000'],
    ]);
    for (const e of es) expect(text.slice(e.start, e.end)).toBe(e.text);
  });

  it('recognises the common date formats', () => {
    const text = 'Due 15/08/2024, or 5-1-2025, or 12 March 2024, or March 12, 2024, or 1st Jan 2025.';
    expect(simple(extractEntities(text)).map((x) => x[1])).toEqual([
      '15/08/2024',
      '5-1-2025',
      '12 March 2024',
      'March 12, 2024',
      '1st Jan 2025',
    ]);
  });

  it('recognises rupee and dollar amounts, including lakh and crore', () => {
    const text = 'Rs. 500 fee, INR 2,500.50 tax, $20 tip, USD 3k bonus, ₹3 lakh loan, 2.5 crore deal.';
    expect(simple(extractEntities(text)).map((x) => x[1])).toEqual([
      'Rs. 500',
      'INR 2,500.50',
      '$20',
      'USD 3k',
      '₹3 lakh',
      '2.5 crore',
    ]);
  });

  it('ignores bare numbers and does not swallow trailing punctuation', () => {
    expect(extractEntities('Order 12345 has 3 items')).toEqual([]);
    const es = extractEntities('Paid ₹500, thanks. Mail a@b.com.');
    expect(simple(es)).toEqual([
      ['amount', '₹500'],
      ['email', 'a@b.com'],
    ]);
  });

  it('works with emoji before the entity (UTF-16 offsets)', () => {
    const text = '🎉 Paid ₹999 🎉';
    const [e] = extractEntities(text);
    expect(e!.start).toBe(text.indexOf('₹'));
    expect(text.slice(e!.start, e!.end)).toBe('₹999');
    expect(extractEntities('')).toEqual([]);
  });
});

describe('L2 · normalize dates and INR amounts', () => {
  it('normalizeDate returns ISO dates, day first for slashes', () => {
    expect(normalizeDate('2024-03-15')).toBe('2024-03-15');
    expect(normalizeDate('05/03/2024')).toBe('2024-03-05'); // 5 March, Indian style
    expect(normalizeDate('5.3.2024')).toBe('2024-03-05');
    expect(normalizeDate('1st Jan 2025')).toBe('2025-01-01');
    expect(normalizeDate('Sept 9, 2023')).toBe('2023-09-09');
  });

  it('normalizeDate rejects impossible dates, with leap years', () => {
    expect(normalizeDate('31/02/2024')).toBeNull();
    expect(normalizeDate('29/02/2023')).toBeNull();
    expect(normalizeDate('29/02/2024')).toBe('2024-02-29');
    expect(normalizeDate('2024-13-01')).toBeNull();
    expect(normalizeDate('not a date')).toBeNull();
  });

  it('parseAmount understands Indian grouping and units', () => {
    expect(parseAmount('₹1,50,000')).toEqual({ currency: 'INR', value: 150000 });
    expect(parseAmount('Rs. 500')).toEqual({ currency: 'INR', value: 500 });
    expect(parseAmount('INR 2,500.50')).toEqual({ currency: 'INR', value: 2500.5 });
    expect(parseAmount('₹3 lakh')).toEqual({ currency: 'INR', value: 300000 });
    expect(parseAmount('2.5 crore')).toEqual({ currency: 'INR', value: 25000000 });
    expect(parseAmount('USD 3k')).toEqual({ currency: 'USD', value: 3000 });
    expect(parseAmount('$0.1')).toEqual({ currency: 'USD', value: 0.1 });
    expect(parseAmount('500')).toBeNull();
  });

  it('extractEntities fills in normalized values and skips invalid dates', () => {
    const es = extractEntities('Meet on 31/02/2024 or 01/03/2024; pay Rs 12,000 to OPS@Acme.IN');
    expect(es.map((e) => e.normalized)).toEqual(['2024-03-01', { currency: 'INR', value: 12000 }, 'ops@acme.in']);
  });
});

describe('L3 · confidence and spans for highlighting', () => {
  it('assigns confidence by how unambiguous the pattern is', () => {
    const es = extractEntities('a@b.com 2024-01-02 25/03/2024 05/03/2024 12 May 2024 ₹5 7 lakh');
    expect(es.map((e) => [e.text, e.confidence])).toEqual([
      ['a@b.com', 0.99],
      ['2024-01-02', 0.95],
      ['25/03/2024', 0.9],
      ['05/03/2024', 0.7],
      ['12 May 2024', 0.9],
      ['₹5', 0.95],
      ['7 lakh', 0.75],
    ]);
  });

  it('minConfidence filters out uncertain entities', () => {
    const es = extractEntities('On 05/03/2024 pay 7 lakh or ₹5', { minConfidence: 0.8 });
    expect(es.map((e) => e.text)).toEqual(['₹5']);
    expect(() => extractEntities('x', { minConfidence: 2 })).toThrow(RangeError);
  });

  it('overlapping matches keep the longer, earlier one', () => {
    // "3 lakh" alone would also match; the symbol form starts earlier and is longer.
    const es = extractEntities('loan of ₹3 lakh');
    expect(es).toHaveLength(1);
    expect(es[0]).toMatchObject({ text: '₹3 lakh', confidence: 0.95 });
  });

  it('highlight wraps each entity without breaking offsets', () => {
    const text = '🎉 Pay ₹999 by 2024-01-31 🎉';
    expect(highlight(text, extractEntities(text))).toBe('🎉 Pay [[amount:₹999]] by [[date:2024-01-31]] 🎉');
    expect(highlight(text, extractEntities(text), (e) => `<mark>${e.text}</mark>`)).toBe(
      '🎉 Pay <mark>₹999</mark> by <mark>2024-01-31</mark> 🎉',
    );
    expect(highlight('nothing here', [])).toBe('nothing here');
  });

  it('highlight rejects overlapping or stale spans', () => {
    const text = 'Pay ₹999 now';
    const [e] = extractEntities(text);
    expect(() => highlight(text, [e!, { ...e!, start: e!.start + 1, end: e!.end + 1, text: text.slice(e!.start + 1, e!.end + 1) }])).toThrow(
      /overlap/,
    );
    expect(() => highlight('Different text', [e!])).toThrow(/span/);
  });
});
