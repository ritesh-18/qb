// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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

// L2
export interface MarketOrder {
  id: string;
  side: Side;
  qty: number;
}

// L3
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

export class OrderBook {
  constructor(opts?: { onTrade?: (t: Trade) => void }) {
    throw new Error('TODO: implement OrderBook');
  }

  // L1
  placeLimit(order: LimitOrder): Trade[] {
    throw new Error('TODO');
  }

  bestBid(): number | null {
    throw new Error('TODO');
  }

  bestAsk(): number | null {
    throw new Error('TODO');
  }

  depth(side: Side): Array<{ price: number; qty: number }> {
    throw new Error('TODO');
  }

  getOrder(id: string): RestingOrder | undefined {
    throw new Error('TODO');
  }

  // L2
  placeMarket(order: MarketOrder): { trades: Trade[]; unfilledQty: number } {
    throw new Error('TODO');
  }

  // L3
  get lastPrice(): number | null {
    throw new Error('TODO');
  }

  cancel(id: string): boolean {
    throw new Error('TODO');
  }

  modify(id: string, change: { price?: number; qty?: number }): Trade[] {
    throw new Error('TODO');
  }

  placeStop(order: StopOrder): Trade[] {
    throw new Error('TODO');
  }
}
