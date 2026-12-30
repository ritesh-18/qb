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
  private readonly startingPrice: number;
  private readonly increment: number;
  private readonly now: () => number;
  private readonly reservePrice?: number;
  private readonly snipeWindow: number;
  private readonly extensionMs: number;
  private end: number;
  private leaderId: string | null = null;
  private leaderMax = 0; // hidden: the most the leader is willing to pay
  private current: number | null = null; // visible price

  constructor(opts: AuctionOptions) {
    if (!(opts.startingPrice > 0)) throw new RangeError('startingPrice must be > 0');
    const increment = opts.increment ?? 1;
    if (!(increment > 0)) throw new RangeError('increment must be > 0');
    this.startingPrice = opts.startingPrice;
    this.increment = increment;
    this.now = opts.now ?? Date.now;
    this.end = opts.endsAt;
    this.reservePrice = opts.reservePrice;
    this.snipeWindow = opts.antiSnipeWindowMs ?? 0;
    this.extensionMs = opts.extensionMs ?? this.snipeWindow;
  }

  // ---------- L1 ----------

  get endsAt(): number {
    return this.end;
  }

  isOpen(): boolean {
    return this.now() < this.end;
  }

  state(): AuctionState {
    return { leader: this.leaderId, price: this.current, endsAt: this.end };
  }

  minNextBid(): number {
    return this.current === null ? this.startingPrice : this.current + this.increment;
  }

  /** An exact bid: if it takes the lead, the price becomes exactly `amount`. */
  bid(bidder: string, amount: number): AuctionState {
    this.checkBid(amount);
    if (bidder === this.leaderId) throw new BidError('ALREADY_LEADING', `${bidder} is already winning`);
    if (this.leaderId === null || amount > this.leaderMax) {
      this.leaderId = bidder;
      this.leaderMax = amount;
      this.current = amount;
    } else {
      // A proxy leader defends automatically, up to their max.
      this.current = Math.min(this.leaderMax, amount + this.increment);
    }
    return this.accepted();
  }

  result(): AuctionResult {
    if (this.isOpen()) throw new Error('auction is still open');
    if (this.leaderId === null || this.current === null) return { status: 'no_bids' };
    if (this.reservePrice !== undefined && this.current < this.reservePrice) {
      return { status: 'reserve_not_met', highestBid: this.current };
    }
    return { status: 'sold', winner: this.leaderId, price: this.current };
  }

  // ---------- L2 ----------

  /**
   * A maximum bid (eBay-style). The system bids for you, one increment at a time,
   * only as high as needed to stay ahead, never above `maxAmount`.
   */
  proxyBid(bidder: string, maxAmount: number): AuctionState {
    if (bidder === this.leaderId) {
      if (!this.isOpen()) throw new BidError('CLOSED', 'auction has ended');
      if (!(maxAmount > this.leaderMax)) throw new BidError('TOO_LOW', 'new max must be above your current max');
      this.leaderMax = maxAmount; // raising your own max doesn't move the price
      return this.accepted();
    }
    this.checkBid(maxAmount);
    if (this.leaderId === null) {
      this.leaderId = bidder;
      this.leaderMax = maxAmount;
      this.current = this.startingPrice;
    } else if (maxAmount > this.leaderMax) {
      this.current = Math.min(maxAmount, this.leaderMax + this.increment);
      this.leaderId = bidder;
      this.leaderMax = maxAmount;
    } else {
      // Tie goes to the earlier bidder, who is already leading.
      this.current = Math.min(this.leaderMax, maxAmount + this.increment);
    }
    return this.accepted();
  }

  // ---------- L3 ----------

  isReserveMet(): boolean {
    return this.reservePrice === undefined || (this.current !== null && this.current >= this.reservePrice);
  }

  // ---------- internals ----------

  private checkBid(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) throw new BidError('INVALID', 'amount must be a positive number');
    if (!this.isOpen()) throw new BidError('CLOSED', 'auction has ended');
    if (amount < this.minNextBid()) throw new BidError('TOO_LOW', `minimum bid is ${this.minNextBid()}`);
  }

  /** Runs after every accepted bid: reserve bump and anti-sniping extension. */
  private accepted(): AuctionState {
    // If the leader's max already covers the reserve, show the reserve as the price (eBay does this).
    if (this.reservePrice !== undefined && this.current !== null && this.current < this.reservePrice) {
      if (this.leaderMax >= this.reservePrice) this.current = this.reservePrice;
    }
    const t = this.now();
    if (this.snipeWindow > 0 && this.end - t <= this.snipeWindow) {
      this.end = Math.max(this.end, t + this.extensionMs);
    }
    return this.state();
  }
}
