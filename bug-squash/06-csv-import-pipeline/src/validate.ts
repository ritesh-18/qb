export interface Product {
  id: string;
  name: string;
  priceCents: number;
  stock: number;
  category: string;
}

export type ValidationResult =
  | { ok: true; value: Product }
  | { ok: false; errors: string[] };

export const REQUIRED_COLUMNS = ['id', 'name', 'price', 'stock', 'category'] as const;

/** Ids are case-sensitive and may contain inner spaces ("BOX 10"). Only the ends are trimmed. */
export function normalizeId(raw: string): string {
  return raw.replace(/\s+/g, '');
}

export function parsePriceCents(raw: string): number | undefined {
  const text = raw.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return undefined;
  return Math.round(Number(text) * 100);
}

export function parseStock(raw: string): number | undefined {
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return undefined;
  return Number(text);
}

export function validateProduct(record: Record<string, string>): ValidationResult {
  const errors: string[] = [];

  const id = normalizeId(record.id ?? '');
  if (id === '') errors.push('id is required');

  const name = (record.name ?? '').trim();
  if (name === '') errors.push('name is required');

  const priceCents = parsePriceCents(record.price ?? '');
  if (priceCents === undefined) errors.push(`price "${record.price ?? ''}" is not a valid amount`);

  const stock = parseStock(record.stock ?? '');
  if (stock === undefined) errors.push(`stock "${record.stock ?? ''}" is not a whole number`);

  const category = (record.category ?? '').toLowerCase();

  if (errors.length > 0 || priceCents === undefined || stock === undefined) {
    return { ok: false, errors };
  }
  return { ok: true, value: { id, name, priceCents, stock, category } };
}
