import { describe, expect, it, beforeEach } from 'vitest';
import { InMemoryProductDb, importProducts } from '../src/index';

const HEADER = 'id,name,price,stock,category';

describe('checks: csv import pipeline', () => {
  let db: InMemoryProductDb;

  beforeEach(() => {
    db = new InMemoryProductDb();
  });

  it('imports a file with Windows (CRLF) line endings', async () => {
    const text = [HEADER, 'SKU-1,Rake,12.00,3,garden', 'SKU-2,Hose,20.00,1,garden'].join('\r\n') + '\r\n';
    const report = await importProducts(text, db, { batchSize: 2 });
    expect(report.errors).toEqual([]);
    expect(db.byCategory('garden')).toHaveLength(2);
  });

  it('keeps ids that differ only by inner spaces apart', async () => {
    const text = [HEADER, 'BOX 10,Small box,1.00,5,storage', 'BOX10,Box of ten,9.00,2,storage'].join('\n');
    await importProducts(text, db, { batchSize: 2 });
    expect(db.count()).toBe(2);
    expect(db.get('BOX 10')?.name).toBe('Small box');
    expect(db.get('BOX10')?.name).toBe('Box of ten');
  });

  it('reports file line numbers even when the file has blank lines', async () => {
    const text = [HEADER, 'SKU-1,Mug,4.50,10,kitchen', '', 'SKU-2,Cup,free,4,kitchen'].join('\n');
    const report = await importProducts(text, db, { batchSize: 1 });
    expect(report.errors.map((e) => e.row)).toEqual([4]);
  });

  it('imports a single row with the default batch size', async () => {
    const report = await importProducts(`${HEADER}\nSKU-1,Mug,4.50,10,kitchen`, db);
    expect(report.inserted).toBe(1);
    expect(db.get('SKU-1')).toBeDefined();
  });

  it('handles a quoted field with both a comma and an escaped quote', async () => {
    const text = `${HEADER}\nSKU-5,"Frame, 8"" x 10""",7.00,2,home`;
    const report = await importProducts(text, db, { batchSize: 1 });
    expect(report.errors).toEqual([]);
    expect(db.get('SKU-5')?.name).toBe('Frame, 8" x 10"');
  });

  it('handles a BOM and CRLF together', async () => {
    const text = '\uFEFF' + [HEADER, 'SKU-1,Rake,12.00,3,garden'].join('\r\n');
    const report = await importProducts(text, db, { batchSize: 1 });
    expect(report.inserted).toBe(1);
    expect(db.get('SKU-1')?.category).toBe('garden');
  });
});
