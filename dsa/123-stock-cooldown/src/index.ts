// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface TradeOptions {
  fee?: number; // paid once per completed trade (on the sell). Default 0.
  cooldown?: number; // days you must wait after a sell before the next buy. Default 1.
}

export type Trade = [buyDay: number, sellDay: number];

// L1: one-day cooldown, no fee.
export function maxProfitCooldown(prices: number[]): number {
  throw new Error('TODO');
}

// L2: any cooldown, a fee per trade, O(n) time.
export function maxProfitGeneral(prices: number[], opts?: TradeOptions): number {
  throw new Error('TODO');
}

// L3: the actual trades that reach the best profit.
export function bestTrades(prices: number[], opts?: TradeOptions): Trade[] {
  throw new Error('TODO');
}
