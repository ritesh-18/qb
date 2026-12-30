import { describe, it, expect } from 'vitest';
import { maxProfitCooldown, maxProfitGeneral, bestTrades, type Trade } from '../src/index';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomPrices(rand: () => number, n: number, max = 20): number[] {
  return Array.from({ length: n }, () => Math.floor(rand() * max));
}

// Brute force: try every action on every day (exponential, n <= 12).
function bruteProfit(prices: number[], fee = 0, cooldown = 1): number {
  const go = (day: number, holding: boolean, canBuyFrom: number, profit: number): number => {
    if (day === prices.length) return profit;
    const p = prices[day]!;
    let best = go(day + 1, holding, canBuyFrom, profit); // do nothing
    if (holding) best = Math.max(best, go(day + 1, false, day + cooldown + 1, profit + p - fee));
    else if (day >= canBuyFrom) best = Math.max(best, go(day + 1, true, canBuyFrom, profit - p));
    return best;
  };
  return go(0, false, 0, 0);
}

// Returns the profit of the trades, or NaN if any trade breaks a rule.
function checkTrades(prices: number[], trades: Trade[], fee: number, cooldown: number): number {
  let lastSell = -Infinity;
  let profit = 0;
  for (const [buy, sell] of trades) {
    const legal =
      Number.isInteger(buy) && Number.isInteger(sell) && buy >= 0 && sell < prices.length && buy < sell && buy >= lastSell + cooldown + 1;
    if (!legal) return NaN;
    lastSell = sell;
    profit += prices[sell]! - prices[buy]! - fee;
  }
  return profit;
}

describe('L1 · one-day cooldown', () => {
  it('solves the classic example', () => {
    expect(maxProfitCooldown([1, 2, 3, 0, 2])).toBe(3); // buy, sell, cooldown, buy, sell
  });

  it('empty, single day, all equal and falling prices give 0', () => {
    expect(maxProfitCooldown([])).toBe(0);
    expect(maxProfitCooldown([5])).toBe(0);
    expect(maxProfitCooldown([3, 3, 3, 3])).toBe(0);
    expect(maxProfitCooldown([9, 7, 4, 1])).toBe(0);
  });

  it('a rising market is one long trade', () => {
    expect(maxProfitCooldown([1, 2, 3, 4, 5])).toBe(4);
  });

  it('the cooldown can make you skip a profitable trade', () => {
    // Without a cooldown you'd take both trades (1 + 4 = 5). Here day 2 is a cooldown day.
    expect(maxProfitCooldown([1, 2, 0, 4])).toBe(4);
    expect(maxProfitCooldown([1, 4, 2, 7])).toBe(6);
  });

  it('matches brute force on random prices', () => {
    const rand = rng(123);
    for (let i = 0; i < 200; i++) {
      const prices = randomPrices(rand, Math.floor(rand() * 12));
      expect(maxProfitCooldown(prices)).toBe(bruteProfit(prices));
    }
  });
});

describe('L2 · any cooldown, a fee, O(n)', () => {
  it('defaults to cooldown 1 and no fee', () => {
    expect(maxProfitGeneral([1, 2, 3, 0, 2])).toBe(3);
    expect(maxProfitGeneral([])).toBe(0);
  });

  it('handles a fee with no cooldown', () => {
    expect(maxProfitGeneral([1, 3, 2, 8, 4, 9], { fee: 2, cooldown: 0 })).toBe(8);
    expect(maxProfitGeneral([1, 3, 7, 5, 10, 3], { fee: 3, cooldown: 0 })).toBe(6);
  });

  it('a long cooldown limits you to fewer trades', () => {
    expect(maxProfitGeneral([1, 5, 1, 5, 1, 5], { cooldown: 0 })).toBe(12);
    expect(maxProfitGeneral([1, 5, 1, 5, 1, 5], { cooldown: 1 })).toBe(8);
    expect(maxProfitGeneral([1, 5, 1, 5, 1, 5], { cooldown: 2 })).toBe(8);
    expect(maxProfitGeneral([1, 5, 1, 5, 1, 5], { cooldown: 3 })).toBe(4);
    expect(maxProfitGeneral([1, 5, 1, 5, 1, 5], { cooldown: 10 })).toBe(4);
  });

  it('matches brute force for random fees and cooldowns', () => {
    const rand = rng(8);
    for (let i = 0; i < 200; i++) {
      const prices = randomPrices(rand, Math.floor(rand() * 12));
      const fee = Math.floor(rand() * 4);
      const cooldown = Math.floor(rand() * 4);
      expect(maxProfitGeneral(prices, { fee, cooldown })).toBe(bruteProfit(prices, fee, cooldown));
    }
  });

  it('rejects a negative fee or a bad cooldown', () => {
    expect(() => maxProfitGeneral([1, 2], { fee: -1 })).toThrow(RangeError);
    expect(() => maxProfitGeneral([1, 2], { cooldown: -1 })).toThrow(RangeError);
    expect(() => maxProfitGeneral([1, 2], { cooldown: 1.5 })).toThrow(RangeError);
  });

  it('200,000 days with a 5,000-day cooldown in linear time', () => {
    const prices = randomPrices(rng(1), 200_000, 1_000_000);
    const start = performance.now();
    const profit = maxProfitGeneral(prices, { fee: 10, cooldown: 5000 });
    expect(performance.now() - start).toBeLessThan(1500);
    expect(profit).toBeGreaterThan(0);
    expect(maxProfitGeneral(prices, { fee: 10, cooldown: 1 })).toBeGreaterThanOrEqual(profit);
  });
});

describe('L3 · reconstruct the trades', () => {
  it('returns the trades for the classic example', () => {
    const trades = bestTrades([1, 2, 3, 0, 2]);
    expect(checkTrades([1, 2, 3, 0, 2], trades, 0, 1)).toBe(3);
    expect(trades).toHaveLength(2);
  });

  it('returns no trades when nothing is profitable', () => {
    expect(bestTrades([])).toEqual([]);
    expect(bestTrades([7])).toEqual([]);
    expect(bestTrades([5, 4, 3, 2])).toEqual([]);
  });

  it('respects the fee and the cooldown it was given', () => {
    const prices = [1, 3, 2, 8, 4, 9];
    const trades = bestTrades(prices, { fee: 2, cooldown: 0 });
    expect(checkTrades(prices, trades, 2, 0)).toBe(8);
  });

  it('random cases: trades are legal and reach the best profit', () => {
    const rand = rng(42);
    for (let i = 0; i < 200; i++) {
      const prices = randomPrices(rand, Math.floor(rand() * 14));
      const fee = Math.floor(rand() * 3);
      const cooldown = Math.floor(rand() * 3);
      const trades = bestTrades(prices, { fee, cooldown });
      expect(checkTrades(prices, trades, fee, cooldown)).toBe(maxProfitGeneral(prices, { fee, cooldown }));
    }
  });

  it('reconstructs 100,000 days quickly', () => {
    const prices = randomPrices(rng(4), 100_000, 1000);
    const start = performance.now();
    const trades = bestTrades(prices, { cooldown: 2 });
    expect(performance.now() - start).toBeLessThan(1500);
    expect(checkTrades(prices, trades, 0, 2)).toBe(maxProfitGeneral(prices, { cooldown: 2 }));
  });
});
