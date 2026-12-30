// All money is in paise (1 rupee = 100 paise), as integers.

export interface LineItem {
  sku: string;
  pricePaise: number;
  qty: number;
}

export function validateItems(items: LineItem[]): void {
  if (items.length === 0) throw new Error('an order needs at least one item');
  for (const item of items) {
    if (!Number.isInteger(item.pricePaise) || item.pricePaise <= 0) throw new Error(`bad price for ${item.sku}`);
    if (!Number.isInteger(item.qty) || item.qty <= 0) throw new Error(`bad quantity for ${item.sku}`);
  }
}

export function orderTotal(items: LineItem[]): number {
  return items.reduce((sum, item) => sum + item.pricePaise * item.qty, 0);
}
