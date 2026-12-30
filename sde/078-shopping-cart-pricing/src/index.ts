// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface CartLine {
  sku: string;
  name: string;
  unitPrice: number; // paise, integer
  qty: number;
  category?: string;
  taxRate?: number; // 0.18 for 18% GST
}

// L2 / L3
interface PromoBase {
  id: string;
  exclusive?: boolean; // L3: cannot be combined with any other promotion
  group?: string; // L3: at most one promotion per group
}

export type Promotion =
  | (PromoBase & { type: 'percent'; percent: number; category?: string })
  | (PromoBase & { type: 'bxgy'; sku: string; buy: number; get: number })
  | (PromoBase & { type: 'threshold'; minSubtotal: number; amountOff: number });

export interface AppliedPromotion {
  promoId: string;
  amount: number;
  description: string;
}

export interface RejectedPromotion {
  promoId: string;
  reason: 'not_applicable' | 'not_best';
}

export interface PriceResult {
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  applied: AppliedPromotion[];
  rejected: RejectedPromotion[];
}

// L1
export class Cart {
  constructor() {
    throw new Error('TODO: implement Cart');
  }

  add(line: CartLine): void {
    throw new Error('TODO');
  }

  setQty(sku: string, qty: number): void {
    throw new Error('TODO');
  }

  remove(sku: string): boolean {
    throw new Error('TODO');
  }

  lines(): CartLine[] {
    throw new Error('TODO');
  }

  totals(): PriceResult {
    throw new Error('TODO');
  }
}

// L1 (no promotions), L2 (promotions), L3 (stacking rules and best combination)
export function priceCart(lines: CartLine[], promotions: Promotion[] = []): PriceResult {
  throw new Error('TODO');
}
