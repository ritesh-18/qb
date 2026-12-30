export interface SkuOptions {
  /** Most units one reservation may hold. */
  maxPerOrder: number;
  /** Below this many available units the product page shows "only a few left". */
  lowStockThreshold: number;
}

export const DEFAULT_SKU_OPTIONS: SkuOptions = { maxPerOrder: 5, lowStockThreshold: 3 };

export interface StockRow extends SkuOptions {
  sku: string;
  /** Units physically in the warehouse. */
  onHand: number;
  /** Units held by active reservations. Available = onHand - reserved. */
  reserved: number;
}

/** Every call to the database takes a moment. Other requests run in between. */
const io = () => new Promise<void>((resolve) => queueMicrotask(resolve));

/**
 * Stands in for the stock table. Like a real database it is async and hands
 * out copies: change a row, then save() it.
 */
export class InventoryStore {
  private readonly rows = new Map<string, StockRow>();

  addSku(sku: string, onHand: number, options: Partial<SkuOptions> = {}): void {
    if (this.rows.has(sku)) throw new Error(`duplicate sku ${sku}`);
    const row: StockRow = Object.assign({}, DEFAULT_SKU_OPTIONS, options, { sku, onHand, reserved: 0 });
    this.rows.set(sku, row);
  }

  async get(sku: string): Promise<StockRow> {
    await io();
    const row = this.rows.get(sku);
    if (!row) throw new Error(`unknown sku ${sku}`);
    return { ...row };
  }

  async save(row: StockRow): Promise<void> {
    await io();
    if (!this.rows.has(row.sku)) throw new Error(`unknown sku ${row.sku}`);
    this.rows.set(row.sku, { ...row });
  }

  skus(): string[] {
    return [...this.rows.keys()];
  }
}
