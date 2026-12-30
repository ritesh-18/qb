export type Side = 'buy' | 'sell';

export interface Trade {
  seq: number; // 1, 2, 3, ... across the whole book
  buyOrderId: string;
  sellOrderId: string;
  price: number; // always the resting order's price
  qty: number;
}

export interface LimitOrder {
  id: string;
  side: Side;
  price: number;
  qty: number;
}

export interface MarketOrder {
  id: string;
  side: Side;
  qty: number;
}

export interface StopOrder {
  id: string;
  side: Side;
  stopPrice: number;
  qty: number;
}

export interface RestingOrder {
  id: string;
  side: Side;
  price: number;
  remainingQty: number;
}

/** One side of the book: price levels kept sorted best-first, FIFO queue inside each level. */
class BookSide {
  // Map keeps insertion order, so each level is a FIFO queue with O(1) delete by id.
  readonly levels = new Map<number, Map<string, RestingOrder>>();
  readonly prices: number[] = []; // best price first

  constructor(private readonly better: (a: number, b: number) => boolean) {}

  best(): number | null {
    return this.prices[0] ?? null;
  }

  add(order: RestingOrder): void {
    let level = this.levels.get(order.price);
    if (!level) {
      level = new Map();
      this.levels.set(order.price, level);
      let lo = 0, hi = this.prices.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (this.better(this.prices[mid]!, order.price)) lo = mid + 1;
        else hi = mid;
      }
      this.prices.splice(lo, 0, order.price);
    }
    level.set(order.id, order);
  }

  remove(order: RestingOrder): void {
    const level = this.levels.get(order.price);
    if (!level) return;
    level.delete(order.id);
    if (level.size === 0) {
      this.levels.delete(order.price);
      this.prices.splice(this.prices.indexOf(order.price), 1);
    }
  }
}

export class OrderBook {
  private readonly bids = new BookSide((a, b) => a > b);
  private readonly asks = new BookSide((a, b) => a < b);
  private readonly resting = new Map<string, RestingOrder>();
  private readonly seenIds = new Set<string>();
  private readonly stops: StopOrder[] = [];
  private seq = 0;
  private last: number | null = null;
  private readonly onTrade?: (t: Trade) => void;

  constructor(opts: { onTrade?: (t: Trade) => void } = {}) {
    this.onTrade = opts.onTrade;
  }

  // ---------- L1 ----------

  placeLimit(order: LimitOrder): Trade[] {
    this.validate(order.id, order.qty);
    if (!(order.price > 0) || !Number.isFinite(order.price)) throw new RangeError('price must be > 0');
    this.seenIds.add(order.id);
    const trades: Trade[] = [];
    const left = this.match(order.id, order.side, order.qty, order.price, trades);
    if (left > 0) this.rest({ id: order.id, side: order.side, price: order.price, remainingQty: left });
    this.triggerStops(trades);
    return trades;
  }

  bestBid(): number | null {
    return this.bids.best();
  }

  bestAsk(): number | null {
    return this.asks.best();
  }

  /** Aggregated quantity per price level, best price first. */
  depth(side: Side): Array<{ price: number; qty: number }> {
    const book = side === 'buy' ? this.bids : this.asks;
    return book.prices.map((price) => {
      let qty = 0;
      for (const o of book.levels.get(price)!.values()) qty += o.remainingQty;
      return { price, qty };
    });
  }

  getOrder(id: string): RestingOrder | undefined {
    const o = this.resting.get(id);
    return o && { ...o };
  }

  // ---------- L2 ----------

  placeMarket(order: MarketOrder): { trades: Trade[]; unfilledQty: number } {
    this.validate(order.id, order.qty);
    this.seenIds.add(order.id);
    const trades: Trade[] = [];
    const unfilledQty = this.match(order.id, order.side, order.qty, null, trades);
    this.triggerStops(trades);
    return { trades, unfilledQty }; // a market order never rests
  }

  // ---------- L3 ----------

  get lastPrice(): number | null {
    return this.last;
  }

  cancel(id: string): boolean {
    const o = this.resting.get(id);
    if (o) {
      this.sideOf(o.side).remove(o);
      this.resting.delete(id);
      return true;
    }
    const i = this.stops.findIndex((s) => s.id === id);
    if (i === -1) return false;
    this.stops.splice(i, 1);
    return true;
  }

  /**
   * Reducing quantity at the same price keeps time priority (exchanges allow this).
   * Any price change or quantity increase is cancel + new order: back of the queue, may match.
   */
  modify(id: string, change: { price?: number; qty?: number }): Trade[] {
    const o = this.resting.get(id);
    if (!o) throw new Error(`unknown order ${id}`);
    const qty = change.qty ?? o.remainingQty;
    const price = change.price ?? o.price;
    if (!Number.isInteger(qty) || qty <= 0) throw new RangeError('qty must be a positive integer');
    if (!(price > 0)) throw new RangeError('price must be > 0');
    if (price === o.price && qty <= o.remainingQty) {
      o.remainingQty = qty;
      return [];
    }
    this.cancel(id);
    const trades: Trade[] = [];
    const left = this.match(id, o.side, qty, price, trades);
    if (left > 0) this.rest({ id, side: o.side, price, remainingQty: left });
    this.triggerStops(trades);
    return trades;
  }

  placeStop(order: StopOrder): Trade[] {
    this.validate(order.id, order.qty);
    if (!(order.stopPrice > 0)) throw new RangeError('stopPrice must be > 0');
    this.seenIds.add(order.id);
    this.stops.push({ ...order });
    const trades: Trade[] = [];
    this.triggerStops(trades);
    return trades;
  }

  // ---------- internals ----------

  private validate(id: string, qty: number): void {
    if (this.seenIds.has(id)) throw new Error(`duplicate order id ${id}`);
    if (!Number.isInteger(qty) || qty <= 0) throw new RangeError('qty must be a positive integer');
  }

  private sideOf(side: Side): BookSide {
    return side === 'buy' ? this.bids : this.asks;
  }

  private rest(o: RestingOrder): void {
    this.sideOf(o.side).add(o);
    this.resting.set(o.id, o);
  }

  /** Match against the opposite side. `limit === null` means a market order. Returns the unfilled qty. */
  private match(id: string, side: Side, qty: number, limit: number | null, trades: Trade[]): number {
    const opposite = side === 'buy' ? this.asks : this.bids;
    while (qty > 0) {
      const best = opposite.best();
      if (best === null) break;
      if (limit !== null && (side === 'buy' ? best > limit : best < limit)) break;
      const level = opposite.levels.get(best)!;
      const maker = level.values().next().value!; // oldest order at the best price
      const fill = Math.min(qty, maker.remainingQty);
      qty -= fill;
      maker.remainingQty -= fill;
      if (maker.remainingQty === 0) {
        opposite.remove(maker);
        this.resting.delete(maker.id);
      }
      const trade: Trade = {
        seq: ++this.seq,
        buyOrderId: side === 'buy' ? id : maker.id,
        sellOrderId: side === 'sell' ? id : maker.id,
        price: best,
        qty: fill,
      };
      this.last = best;
      trades.push(trade);
      this.onTrade?.(trade);
    }
    return qty;
  }

  /** Fire stops whose condition holds, oldest first, until none are left to fire (cascades). */
  private triggerStops(trades: Trade[]): void {
    for (;;) {
      const last = this.last;
      if (last === null) return;
      const i = this.stops.findIndex((s) => (s.side === 'buy' ? last >= s.stopPrice : last <= s.stopPrice));
      if (i === -1) return;
      const [stop] = this.stops.splice(i, 1);
      this.match(stop!.id, stop!.side, stop!.qty, null, trades);
    }
  }
}
