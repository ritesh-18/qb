import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OrderBook, type Trade } from '../src/index';

let book: OrderBook;
beforeEach(() => {
  book = new OrderBook();
});

const brief = (ts: Trade[]) => ts.map((t) => [t.buyOrderId, t.sellOrderId, t.price, t.qty]);

describe('L1 · limit orders with price-time priority', () => {
  it('rests orders that do not cross, and reports best bid and ask', () => {
    expect(book.bestBid()).toBeNull();
    expect(book.placeLimit({ id: 'b1', side: 'buy', price: 99, qty: 10 })).toEqual([]);
    expect(book.placeLimit({ id: 'b2', side: 'buy', price: 100, qty: 5 })).toEqual([]);
    expect(book.placeLimit({ id: 's1', side: 'sell', price: 102, qty: 7 })).toEqual([]);
    expect(book.bestBid()).toBe(100);
    expect(book.bestAsk()).toBe(102);
    expect(book.depth('buy')).toEqual([
      { price: 100, qty: 5 },
      { price: 99, qty: 10 },
    ]);
  });

  it('a crossing order trades at the resting price', () => {
    book.placeLimit({ id: 's1', side: 'sell', price: 101, qty: 5 });
    const trades = book.placeLimit({ id: 'b1', side: 'buy', price: 105, qty: 5 });
    expect(trades).toEqual([{ seq: 1, buyOrderId: 'b1', sellOrderId: 's1', price: 101, qty: 5 }]);
    expect(book.bestAsk()).toBeNull();
    expect(book.bestBid()).toBeNull();
  });

  it('better prices fill first, then earlier orders at the same price', () => {
    book.placeLimit({ id: 's-late', side: 'sell', price: 100, qty: 3 });
    book.placeLimit({ id: 's-cheap', side: 'sell', price: 99, qty: 3 });
    book.placeLimit({ id: 's-later', side: 'sell', price: 100, qty: 3 });
    const trades = book.placeLimit({ id: 'b', side: 'buy', price: 100, qty: 7 });
    expect(brief(trades)).toEqual([
      ['b', 's-cheap', 99, 3],
      ['b', 's-late', 100, 3],
      ['b', 's-later', 100, 1],
    ]);
    expect(book.getOrder('s-later')).toEqual({ id: 's-later', side: 'sell', price: 100, remainingQty: 2 });
    expect(book.getOrder('s-late')).toBeUndefined();
  });

  it('a partly filled limit order rests with the remainder', () => {
    book.placeLimit({ id: 'b1', side: 'buy', price: 50, qty: 4 });
    const trades = book.placeLimit({ id: 's1', side: 'sell', price: 49, qty: 10 });
    expect(brief(trades)).toEqual([['b1', 's1', 50, 4]]);
    expect(book.bestAsk()).toBe(49);
    expect(book.depth('sell')).toEqual([{ price: 49, qty: 6 }]);
  });

  it('validates quantity, price and duplicate ids', () => {
    expect(() => book.placeLimit({ id: 'x', side: 'buy', price: 10, qty: 0 })).toThrow(RangeError);
    expect(() => book.placeLimit({ id: 'x', side: 'buy', price: 10, qty: 1.5 })).toThrow(RangeError);
    expect(() => book.placeLimit({ id: 'x', side: 'buy', price: 0, qty: 1 })).toThrow(RangeError);
    book.placeLimit({ id: 'x', side: 'buy', price: 10, qty: 1 });
    expect(() => book.placeLimit({ id: 'x', side: 'sell', price: 20, qty: 1 })).toThrow(/duplicate/);
  });
});

describe('L2 · market orders and partial fills', () => {
  it('a market order sweeps several levels', () => {
    book.placeLimit({ id: 's1', side: 'sell', price: 10, qty: 2 });
    book.placeLimit({ id: 's2', side: 'sell', price: 11, qty: 2 });
    book.placeLimit({ id: 's3', side: 'sell', price: 15, qty: 2 });
    const { trades, unfilledQty } = book.placeMarket({ id: 'm', side: 'buy', qty: 5 });
    expect(brief(trades)).toEqual([
      ['m', 's1', 10, 2],
      ['m', 's2', 11, 2],
      ['m', 's3', 15, 1],
    ]);
    expect(unfilledQty).toBe(0);
    expect(book.depth('sell')).toEqual([{ price: 15, qty: 1 }]);
  });

  it('an unfilled market remainder is dropped, never rested', () => {
    book.placeLimit({ id: 'b1', side: 'buy', price: 20, qty: 3 });
    const { trades, unfilledQty } = book.placeMarket({ id: 'm', side: 'sell', qty: 10 });
    expect(brief(trades)).toEqual([['b1', 'm', 20, 3]]);
    expect(unfilledQty).toBe(7);
    expect(book.bestAsk()).toBeNull();
    expect(book.getOrder('m')).toBeUndefined();
  });

  it('a market order into an empty book fills nothing', () => {
    expect(book.placeMarket({ id: 'm', side: 'buy', qty: 4 })).toEqual({ trades: [], unfilledQty: 4 });
  });

  it('trade sequence numbers keep increasing across calls', () => {
    book.placeLimit({ id: 's1', side: 'sell', price: 10, qty: 1 });
    book.placeLimit({ id: 's2', side: 'sell', price: 10, qty: 1 });
    const a = book.placeMarket({ id: 'm1', side: 'buy', qty: 1 }).trades;
    const b = book.placeMarket({ id: 'm2', side: 'buy', qty: 1 }).trades;
    expect([a[0]!.seq, b[0]!.seq]).toEqual([1, 2]);
    expect(() => book.placeMarket({ id: 'm1', side: 'buy', qty: 1 })).toThrow(/duplicate/);
  });
});

describe('L3 · cancel, modify, stops, events', () => {
  it('cancel removes a resting order and empties its level', () => {
    book.placeLimit({ id: 'b1', side: 'buy', price: 10, qty: 1 });
    book.placeLimit({ id: 'b2', side: 'buy', price: 9, qty: 1 });
    expect(book.cancel('b1')).toBe(true);
    expect(book.cancel('b1')).toBe(false);
    expect(book.cancel('nope')).toBe(false);
    expect(book.bestBid()).toBe(9);
  });

  it('reducing qty keeps time priority; a price change loses it', () => {
    book.placeLimit({ id: 'a', side: 'sell', price: 10, qty: 5 });
    book.placeLimit({ id: 'b', side: 'sell', price: 10, qty: 5 });
    expect(book.modify('a', { qty: 2 })).toEqual([]);
    let trades = book.placeMarket({ id: 'm1', side: 'buy', qty: 1 }).trades;
    expect(trades[0]!.sellOrderId).toBe('a'); // still first in line
    book.modify('a', { price: 11 });
    book.modify('a', { price: 10 }); // back at 10 but now behind b
    trades = book.placeMarket({ id: 'm2', side: 'buy', qty: 1 }).trades;
    expect(trades[0]!.sellOrderId).toBe('b');
    expect(() => book.modify('ghost', { qty: 1 })).toThrow(/unknown order/);
    expect(() => book.modify('a', { qty: 0 })).toThrow(RangeError);
  });

  it('a modify that crosses the spread trades immediately', () => {
    book.placeLimit({ id: 'b1', side: 'buy', price: 10, qty: 3 });
    book.placeLimit({ id: 's1', side: 'sell', price: 12, qty: 3 });
    const trades = book.modify('b1', { price: 12 });
    expect(brief(trades)).toEqual([['b1', 's1', 12, 3]]);
    expect(book.getOrder('b1')).toBeUndefined();
  });

  it('a stop order waits until the last trade price reaches it, then trades at market', () => {
    book.placeLimit({ id: 's1', side: 'sell', price: 100, qty: 1 });
    book.placeLimit({ id: 's2', side: 'sell', price: 105, qty: 5 });
    expect(book.placeStop({ id: 'stop', side: 'buy', stopPrice: 100, qty: 2 })).toEqual([]);
    expect(book.lastPrice).toBeNull();
    const trades = book.placeMarket({ id: 'm', side: 'buy', qty: 1 }).trades; // trades at 100
    expect(brief(trades)).toEqual([
      ['m', 's1', 100, 1],
      ['stop', 's2', 105, 2],
    ]);
    expect(book.lastPrice).toBe(105);
    expect(book.cancel('stop')).toBe(false); // already triggered
  });

  it('sell stops cascade, and a cancelled stop never fires', () => {
    book.placeLimit({ id: 'b1', side: 'buy', price: 50, qty: 1 });
    book.placeLimit({ id: 'b2', side: 'buy', price: 45, qty: 1 });
    book.placeLimit({ id: 'b3', side: 'buy', price: 40, qty: 1 });
    book.placeStop({ id: 'st1', side: 'sell', stopPrice: 50, qty: 1 });
    book.placeStop({ id: 'st2', side: 'sell', stopPrice: 45, qty: 1 });
    book.placeStop({ id: 'st3', side: 'sell', stopPrice: 30, qty: 1 });
    book.placeStop({ id: 'gone', side: 'sell', stopPrice: 45, qty: 1 });
    expect(book.cancel('gone')).toBe(true);
    const { trades } = book.placeMarket({ id: 'm', side: 'sell', qty: 1 }); // hits 50
    expect(brief(trades)).toEqual([
      ['b1', 'm', 50, 1],
      ['b2', 'st1', 45, 1],
      ['b3', 'st2', 40, 1],
    ]);
    expect(book.bestBid()).toBeNull();
  });

  it('onTrade is called once per trade, in order', () => {
    const onTrade = vi.fn();
    const b = new OrderBook({ onTrade });
    b.placeLimit({ id: 's1', side: 'sell', price: 10, qty: 1 });
    b.placeLimit({ id: 's2', side: 'sell', price: 11, qty: 1 });
    b.placeLimit({ id: 'b1', side: 'buy', price: 11, qty: 2 });
    expect(onTrade).toHaveBeenCalledTimes(2);
    expect(onTrade.mock.calls.map((c) => (c[0] as Trade).sellOrderId)).toEqual(['s1', 's2']);
  });
});
