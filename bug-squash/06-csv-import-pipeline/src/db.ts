import type { Product } from './validate';

/**
 * Stand-in for the products table. insertMany is an upsert keyed by id,
 * like INSERT ... ON CONFLICT (id) DO UPDATE.
 */
export class InMemoryProductDb {
  private readonly rows = new Map<string, Product>();
  /** Size of every batch written, in order. Useful for checking batching. */
  readonly batchSizes: number[] = [];

  async insertMany(products: Product[]): Promise<number> {
    await Promise.resolve();
    for (const product of products) {
      this.rows.set(product.id, { ...product });
    }
    this.batchSizes.push(products.length);
    return products.length;
  }

  get(id: string): Product | undefined {
    const row = this.rows.get(id);
    return row ? { ...row } : undefined;
  }

  count(): number {
    return this.rows.size;
  }

  byCategory(category: string): Product[] {
    return [...this.rows.values()].filter((p) => p.category === category).map((p) => ({ ...p }));
  }
}
