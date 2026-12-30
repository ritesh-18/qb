import { describe, it, expect } from 'vitest';
import { Auction, BidError, type AuctionOptions } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, set: (ms: number) => { t = ms; } };
}

function make(extra: Partial<AuctionOptions> = {}) {
  const clock = fakeClock();
  const auction = new Auction({ startingPrice: 100, endsAt: 1000, now: clock.now, ...extra });
  return { auction, clock };
}

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof BidError) return e.code;
    throw e;
  }
  return 'no error';
}

describe('L1 · bids, highest wins', () => {
  it('the first bid must reach the starting price', () => {
    const { auction } = make();
    expect(auction.state()).toEqual({ leader: null, price: null, endsAt: 1000 });
    expect(auction.minNextBid()).toBe(100);
    expect(codeOf(() => auction.bid('ana', 99))).toBe('TOO_LOW');
    expect(auction.bid('ana', 100)).toEqual({ leader: 'ana', price: 100, endsAt: 1000 });
  });

  it('each new bid must beat the price by the increment (default 1)', () => {
    const { auction } = make();
    auction.bid('ana', 100);
    expect(auction.minNextBid()).toBe(101);
    expect(codeOf(() => auction.bid('ben', 100))).toBe('TOO_LOW');
    auction.bid('ben', 130);
    expect(auction.state()).toMatchObject({ leader: 'ben', price: 130 });
  });

  it('rejects invalid amounts and a leader outbidding themselves', () => {
    const { auction } = make();
    expect(codeOf(() => auction.bid('ana', -5))).toBe('INVALID');
    expect(codeOf(() => auction.bid('ana', Number.NaN))).toBe('INVALID');
    auction.bid('ana', 100);
    expect(codeOf(() => auction.bid('ana', 150))).toBe('ALREADY_LEADING');
  });

  it('closes at endsAt: no more bids, and the highest bidder wins', () => {
    const { auction, clock } = make();
    auction.bid('ana', 100);
    auction.bid('ben', 110);
    clock.set(999);
    expect(auction.isOpen()).toBe(true);
    expect(() => auction.result()).toThrow(/still open/);
    clock.set(1000);
    expect(auction.isOpen()).toBe(false);
    expect(codeOf(() => auction.bid('cy', 500))).toBe('CLOSED');
    expect(auction.result()).toEqual({ status: 'sold', winner: 'ben', price: 110 });
  });

  it('an auction with no bids ends with no_bids', () => {
    const { auction, clock } = make();
    clock.set(2000);
    expect(auction.result()).toEqual({ status: 'no_bids' });
  });
});

describe('L2 · proxy bidding', () => {
  it('a lone proxy bidder pays the starting price', () => {
    const { auction } = make({ increment: 5 });
    expect(auction.proxyBid('ana', 200)).toMatchObject({ leader: 'ana', price: 100 });
  });

  it('the proxy defends automatically, one increment above the challenger', () => {
    const { auction } = make({ increment: 5 });
    auction.proxyBid('ana', 200);
    expect(auction.bid('ben', 120)).toMatchObject({ leader: 'ana', price: 125 });
    expect(auction.proxyBid('ben', 150)).toMatchObject({ leader: 'ana', price: 155 });
  });

  it('a higher max takes the lead at one increment above the old max', () => {
    const { auction } = make({ increment: 5 });
    auction.proxyBid('ana', 200);
    auction.bid('ben', 120);
    expect(auction.proxyBid('cy', 300)).toMatchObject({ leader: 'cy', price: 205 });
  });

  it('the price never exceeds the winner max, and ties go to the earlier bidder', () => {
    const { auction } = make({ increment: 5 });
    auction.proxyBid('ana', 200);
    expect(auction.proxyBid('ben', 198)).toMatchObject({ leader: 'ana', price: 200 });
    const { auction: a2 } = make({ increment: 5 });
    a2.proxyBid('ana', 300);
    expect(a2.proxyBid('ben', 300)).toMatchObject({ leader: 'ana', price: 300 });
  });

  it('the leader can raise their max without moving the price, but not lower it', () => {
    const { auction } = make({ increment: 5 });
    auction.proxyBid('ana', 150);
    auction.bid('ben', 120); // ana 125
    expect(auction.proxyBid('ana', 400)).toMatchObject({ leader: 'ana', price: 125 });
    expect(codeOf(() => auction.proxyBid('ana', 300))).toBe('TOO_LOW');
    expect(auction.proxyBid('ben', 350)).toMatchObject({ leader: 'ana', price: 355 });
  });

  it('an exact bid above every max wins at exactly that amount', () => {
    const { auction } = make({ increment: 5 });
    auction.proxyBid('ana', 200);
    expect(auction.bid('ben', 260)).toMatchObject({ leader: 'ben', price: 260 });
    expect(auction.minNextBid()).toBe(265);
  });
});

describe('L3 · reserve price and anti-sniping', () => {
  it('an auction that ends below the reserve is not sold', () => {
    const { auction, clock } = make({ reservePrice: 500 });
    auction.bid('ana', 300);
    expect(auction.isReserveMet()).toBe(false);
    clock.set(1000);
    expect(auction.result()).toEqual({ status: 'reserve_not_met', highestBid: 300 });
  });

  it('a proxy max that covers the reserve lifts the price to the reserve', () => {
    const { auction, clock } = make({ reservePrice: 500, increment: 10 });
    expect(auction.proxyBid('ana', 800)).toMatchObject({ price: 500 });
    expect(auction.isReserveMet()).toBe(true);
    auction.proxyBid('ben', 600); // ana defends at 610
    clock.set(1000);
    expect(auction.result()).toEqual({ status: 'sold', winner: 'ana', price: 610 });
  });

  it('a bid in the last window extends the auction', () => {
    const { auction, clock } = make({ antiSnipeWindowMs: 100, extensionMs: 100 });
    clock.set(800);
    auction.bid('ana', 100);
    expect(auction.endsAt).toBe(1000); // not inside the window
    clock.set(950);
    auction.bid('ben', 110);
    expect(auction.endsAt).toBe(1050);
    clock.set(1040);
    expect(auction.bid('ana', 120).endsAt).toBe(1140);
    clock.set(1100);
    expect(auction.isOpen()).toBe(true);
  });

  it('rejected bids do not extend the auction, and it still closes', () => {
    const { auction, clock } = make({ antiSnipeWindowMs: 100, extensionMs: 50 });
    auction.bid('ana', 100);
    clock.set(990);
    expect(codeOf(() => auction.bid('ben', 50))).toBe('TOO_LOW');
    expect(auction.endsAt).toBe(1000);
    clock.set(1000);
    expect(codeOf(() => auction.bid('ben', 200))).toBe('CLOSED');
    expect(auction.result()).toEqual({ status: 'sold', winner: 'ana', price: 100 });
  });

  it('anti-sniping is off by default', () => {
    const { auction, clock } = make();
    clock.set(999);
    auction.bid('ana', 100);
    expect(auction.endsAt).toBe(1000);
  });
});
