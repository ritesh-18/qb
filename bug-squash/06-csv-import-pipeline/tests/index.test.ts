import { describe, expect, it, beforeEach } from 'vitest';
import { InMemoryProductDb, importProducts, MissingColumnsError, parseCsv, CsvFormatError, validateProduct } from '../src/index';

const HEADER = 'id,name,price,stock,category';

function csv(...rows: string[]): string {
  return [HEADER, ...rows].join('\n') + '\n';
}

describe('parsing', () => {
  it('reads the header and the data rows', () => {
    const parsed = parseCsv(csv('SKU-1,Mug,4.50,10,kitchen'));
    expect(parsed.header).toEqual(['id', 'name', 'price', 'stock', 'category']);
    expect(parsed.rows.map((r) => r.fields)).toEqual([['SKU-1', 'Mug', '4.50', '10', 'kitchen']]);
  });

  it('unescapes doubled quotes inside a quoted field', () => {
    const parsed = parseCsv(csv('SKU-2,"12"" ruler",1.20,5,office'));
    expect(parsed.rows[0]?.fields[1]).toBe('12" ruler');
  });

  it('skips blank lines', () => {
    const parsed = parseCsv(csv('SKU-1,Mug,4.50,10,kitchen', '', '   ', 'SKU-2,Cup,3.00,4,kitchen'));
    expect(parsed.rows).toHaveLength(2);
  });

  it('rejects an unterminated quoted field', () => {
    expect(() => parseCsv(csv('SKU-3,"Broken,1.00,1,misc'))).toThrow(CsvFormatError);
  });
});

describe('validation', () => {
  it('converts the price to cents', () => {
    const result = validateProduct({ id: 'A', name: 'Lamp', price: '19.99', stock: '3', category: 'home' });
    expect(result).toEqual({ ok: true, value: { id: 'A', name: 'Lamp', priceCents: 1999, stock: 3, category: 'home' } });
  });

  it('collects every problem with a row', () => {
    const result = validateProduct({ id: '', name: 'Lamp', price: '-1', stock: '2.5', category: 'home' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toHaveLength(3);
  });

  it('trims spaces around ids', () => {
    const result = validateProduct({ id: '  SKU-9 ', name: 'Lamp', price: '1', stock: '1', category: 'home' });
    expect(result.ok && result.value.id).toBe('SKU-9');
  });
});

describe('import', () => {
  let db: InMemoryProductDb;

  beforeEach(() => {
    db = new InMemoryProductDb();
  });

  it('imports every valid row of a small file', async () => {
    const report = await importProducts(
      csv('SKU-1,Mug,4.50,10,kitchen', 'SKU-2,Cup,3.00,4,kitchen', 'SKU-3,Pen,0.99,100,office'),
      db,
    );
    expect(report).toEqual({ totalRows: 3, inserted: 3, errors: [] });
    expect(db.count()).toBe(3);
  });

  it('writes rows in batches of the configured size', async () => {
    const rows = ['A', 'B', 'C', 'D'].map((id) => `${id},Item ${id},1.00,1,misc`);
    await importProducts(csv(...rows), db, { batchSize: 2 });
    expect(db.batchSizes).toEqual([2, 2]);
  });

  it('imports a file whose row count is not a multiple of the batch size', async () => {
    const rows = ['A', 'B', 'C', 'D', 'E'].map((id) => `${id},Item ${id},1.00,1,misc`);
    const report = await importProducts(csv(...rows), db, { batchSize: 2 });
    expect(report.inserted).toBe(5);
    expect(db.batchSizes).toEqual([2, 2, 1]);
  });

  it('reports invalid rows using the line number in the file', async () => {
    const report = await importProducts(
      csv('SKU-1,Mug,4.50,10,kitchen', 'SKU-2,Cup,free,4,kitchen', 'SKU-3,Pen,0.99,lots,office'),
      db,
      { batchSize: 1 },
    );
    expect(report.errors.map((e) => e.row)).toEqual([3, 4]);
    expect(report.errors[0]?.message).toContain('price');
  });

  it('keeps a quoted name that contains a comma in one column', async () => {
    const report = await importProducts(
      csv('SKU-7,"Desk lamp, brass",24.00,2,home', 'SKU-8,Bulb,2.00,50,home'),
      db,
      { batchSize: 2 },
    );
    expect(report.errors).toEqual([]);
    expect(db.get('SKU-7')?.name).toBe('Desk lamp, brass');
  });

  it('accepts a file saved as "CSV UTF-8" by Excel', async () => {
    const text = '\uFEFF' + csv('SKU-1,Mug,4.50,10,kitchen', 'SKU-2,Cup,3.00,4,kitchen');
    const report = await importProducts(text, db, { batchSize: 2 });
    expect(report.inserted).toBe(2);
  });

  it('refuses a file without a required column', async () => {
    const text = 'id,name,price\nSKU-1,Mug,4.50\n';
    await expect(importProducts(text, db)).rejects.toThrow(MissingColumnsError);
  });

  it('updates a product that is imported again', async () => {
    await importProducts(csv('SKU-1,Mug,4.50,10,kitchen', 'SKU-2,Cup,3.00,4,kitchen'), db, { batchSize: 2 });
    await importProducts(csv('SKU-1,Mug (large),5.50,8,kitchen', 'SKU-2,Cup,3.00,4,kitchen'), db, { batchSize: 2 });
    expect(db.count()).toBe(2);
    expect(db.get('SKU-1')).toMatchObject({ name: 'Mug (large)', priceCents: 550, stock: 8 });
  });
});
