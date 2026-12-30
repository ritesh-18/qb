// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type BidErrorCode = 'INVALID' | 'TOO_LOW' | 'CLOSED' | 'ALREADY_LEADING';

export class BidError extends Error {
  constructor(
    readonly code: BidErrorCode,
    message: string,
  ) {
    super(`${code}: ${message}`);
    this.name = 'BidError';
  }
}

export interface AuctionOptions {
  startingPrice: number;
  endsAt: number;
  now?: () => number;
  increment?: number; // L2, default 1
  reservePrice?: number; // L3
  antiSnipeWindowMs?: number; // L3, default 0 (off)
  extensionMs?: number; // L3
}

export interface AuctionState {
  leader: string | null;
  price: number | null;
  endsAt: number;
}

export type AuctionResult =
  | { status: 'no_bids' }
  | { status: 'sold'; winner: string; price: number }
  | { status: 'reserve_not_met'; highestBid: number };

export class Auction {
  constructor(opts: AuctionOptions) {
    throw new Error('TODO: implement Auction');
  }

  // L1
  get endsAt(): number {
    throw new Error('TODO');
  }

  isOpen(): boolean {
    throw new Error('TODO');
  }

  state(): AuctionState {
    throw new Error('TODO');
  }

  minNextBid(): number {
    throw new Error('TODO');
  }

  bid(bidder: string, amount: number): AuctionState {
    throw new Error('TODO');
  }

  result(): AuctionResult {
    throw new Error('TODO');
  }

  // L2
  proxyBid(bidder: string, maxAmount: number): AuctionState {
    throw new Error('TODO');
  }

  // L3
  isReserveMet(): boolean {
    throw new Error('TODO');
  }
}
