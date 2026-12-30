export interface CartLine {
  sku: string;
  name: string;
  unitPrice: number; // paise, integer
  qty: number;
  category?: string;
  taxRate?: number; // 0.18 for 18% GST
}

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

const MAX_PROMOS = 15;

function validateLine(l: CartLine): void {
  if (!Number.isInteger(l.unitPrice) || l.unitPrice < 0) throw new RangeError('unitPrice must be a non-negative integer');
  if (!Number.isInteger(l.qty) || l.qty < 1) throw new RangeError('qty must be an integer >= 1');
  const r = l.taxRate ?? 0;
  if (r < 0 || r > 1) throw new RangeError('taxRate must be between 0 and 1');
}

export class Cart {
  private readonly items = new Map<string, CartLine>();

  add(line: CartLine): void {
    validateLine(line);
    const existing = this.items.get(line.sku);
    if (existing) existing.qty += line.qty; // same SKU: one line, more units
    else this.items.set(line.sku, { ...line });
  }

  setQty(sku: string, qty: number): void {
    const line = this.items.get(sku);
    if (!line) throw new Error(`sku ${sku} is not in the cart`);
    if (qty === 0) {
      this.items.delete(sku);
      return;
    }
    validateLine({ ...line, qty });
    line.qty = qty;
  }

  remove(sku: string): boolean {
    return this.items.delete(sku);
  }

  lines(): CartLine[] {
    return [...this.items.values()].map((l) => ({ ...l }));
  }

  totals(): PriceResult {
    return priceCart(this.lines());
  }
}

function describePromotion(p: Promotion): string {
  switch (p.type) {
    case 'percent':
      return `${p.percent}% off${p.category ? ` ${p.category}` : ''}`;
    case 'bxgy':
      return `Buy ${p.buy} get ${p.get} free on ${p.sku}`;
    case 'threshold':
      return `${p.amountOff} off orders of ${p.minSubtotal} or more`;
  }
}

function validatePromo(p: Promotion): void {
  if (p.type === 'percent' && !(p.percent > 0 && p.percent <= 100)) throw new RangeError(`${p.id}: percent must be in (0, 100]`);
  if (p.type === 'bxgy' && !(Number.isInteger(p.buy) && p.buy >= 1 && Number.isInteger(p.get) && p.get >= 1)) {
    throw new RangeError(`${p.id}: buy and get must be integers >= 1`);
  }
  if (p.type === 'threshold' && !(Number.isInteger(p.amountOff) && p.amountOff > 0 && p.minSubtotal >= 0)) {
    throw new RangeError(`${p.id}: bad threshold promotion`);
  }
}

/** Raw value of one promotion on its own, before caps. Zero means "doesn't apply to this cart". */
function lineDiscounts(p: Promotion, lines: CartLine[]): number[] {
  return lines.map((l) => {
    const amount = l.unitPrice * l.qty;
    if (p.type === 'percent') {
      if (p.category !== undefined && l.category !== p.category) return 0;
      return Math.floor((amount * p.percent) / 100); // round discounts down
    }
    if (p.type === 'bxgy') {
      if (l.sku !== p.sku) return 0;
      return Math.floor(l.qty / (p.buy + p.get)) * p.get * l.unitPrice;
    }
    return 0;
  });
}

interface Evaluation {
  result: PriceResult;
  amounts: Map<string, number>;
}

/** Price the cart with exactly this set of promotions, applied in the given order. */
function evaluate(lines: CartLine[], promos: Promotion[]): Evaluation {
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  const remaining = lines.map((l) => l.unitPrice * l.qty); // what's left to discount on each line
  const amounts = new Map<string, number>();

  for (const p of promos) {
    if (p.type === 'threshold') continue;
    const raw = lineDiscounts(p, lines);
    let total = 0;
    raw.forEach((d, i) => {
      const take = Math.min(d, remaining[i]!); // a line can never go below zero
      remaining[i]! -= take;
      total += take;
    });
    amounts.set(p.id, total);
  }

  const tax = lines.reduce((s, l, i) => s + Math.round(remaining[i]! * (l.taxRate ?? 0)), 0);
  let total = remaining.reduce((a, b) => a + b, 0) + tax;

  // Cart-level (threshold) discounts come off after tax, like a store voucher.
  for (const p of promos) {
    if (p.type !== 'threshold') continue;
    const take = subtotal >= p.minSubtotal ? Math.min(p.amountOff, total) : 0;
    total -= take;
    amounts.set(p.id, take);
  }

  const discount = [...amounts.values()].reduce((a, b) => a + b, 0);
  const applied = promos.map((p) => ({ promoId: p.id, amount: amounts.get(p.id)!, description: describePromotion(p) }));
  return { result: { subtotal, discount, tax, total, applied, rejected: [] }, amounts };
}

function isApplicable(p: Promotion, lines: CartLine[]): boolean {
  if (p.type === 'threshold') return lines.reduce((s, l) => s + l.unitPrice * l.qty, 0) >= p.minSubtotal;
  return lineDiscounts(p, lines).some((d) => d > 0);
}

/** Is this set allowed by the stacking rules? */
function compatible(set: Promotion[]): boolean {
  if (set.length > 1 && set.some((p) => p.exclusive)) return false;
  const groups = set.map((p) => p.group).filter((g): g is string => g !== undefined);
  return new Set(groups).size === groups.length;
}

/**
 * Tries every allowed combination of applicable promotions and keeps the one with the
 * biggest discount. Ties: fewer promotions, then the ones listed earliest.
 */
export function priceCart(lines: CartLine[], promotions: Promotion[] = []): PriceResult {
  lines.forEach(validateLine);
  promotions.forEach(validatePromo);
  if (promotions.length > MAX_PROMOS) throw new RangeError(`at most ${MAX_PROMOS} promotions`);
  if (new Set(promotions.map((p) => p.id)).size !== promotions.length) throw new RangeError('duplicate promotion id');

  const candidates = promotions.filter((p) => isApplicable(p, lines));
  let best: { set: Promotion[]; ev: Evaluation; idx: number[] } | null = null;

  for (let mask = 0; mask < 1 << candidates.length; mask++) {
    const idx: number[] = [];
    for (let i = 0; i < candidates.length; i++) if (mask & (1 << i)) idx.push(i);
    const set = idx.map((i) => candidates[i]!);
    if (!compatible(set)) continue;
    const ev = evaluate(lines, set);
    if (!best || better(ev, idx, best.ev, best.idx)) best = { set, ev, idx };
  }

  const chosen = best!; // the empty set is always allowed
  const used = new Set(chosen.set.map((p) => p.id));
  const { result } = chosen.ev;
  result.rejected = promotions
    .filter((p) => !used.has(p.id))
    .map((p) => ({ promoId: p.id, reason: candidates.includes(p) ? 'not_best' : 'not_applicable' }));
  return result;
}

function better(a: Evaluation, ai: number[], b: Evaluation, bi: number[]): boolean {
  if (a.result.discount !== b.result.discount) return a.result.discount > b.result.discount;
  if (ai.length !== bi.length) return ai.length < bi.length;
  for (let i = 0; i < ai.length; i++) if (ai[i] !== bi[i]) return ai[i]! < bi[i]!;
  return false;
}
