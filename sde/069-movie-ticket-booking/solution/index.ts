export type SeatStatus = 'free' | 'held' | 'booked';

export interface ShowSpec {
  id: string;
  rows: number; // 1..26, lettered A, B, C, ...
  seatsPerRow: number;
  startsAt: number; // epoch ms
  basePrice: number; // rupees per seat
  rowSurcharge?: Record<string, number>; // L3, e.g. { J: 150 } for recliners
}

export interface Booking {
  id: string; // 'B1', 'B2', ...
  showId: string;
  userId: string;
  seats: string[];
  amount: number;
  status: 'confirmed' | 'cancelled';
}

export interface Hold {
  id: string; // 'H1', 'H2', ...
  showId: string;
  userId: string;
  seats: string[];
  expiresAt: number;
}

export interface BookingOptions {
  now?: () => number;
  holdTtlMs?: number; // L2, default 5 minutes
}

export class SeatUnavailableError extends Error {
  constructor(readonly seats: string[]) {
    super(`seats not available: ${seats.join(', ')}`);
    this.name = 'SeatUnavailableError';
  }
}

export class HoldExpiredError extends Error {
  constructor(holdId: string) {
    super(`hold ${holdId} has expired`);
    this.name = 'HoldExpiredError';
  }
}

const HOUR = 3_600_000;

interface SeatState {
  status: SeatStatus;
  holdId: string | null;
  bookingId: string | null;
}

interface Show {
  spec: ShowSpec;
  seats: Map<string, SeatState>; // insertion order = A1, A2, ..., B1, ...
}

export class BookingService {
  private readonly shows = new Map<string, Show>();
  private readonly holds = new Map<string, Hold>();
  private readonly bookings = new Map<string, Booking>();
  private readonly expiredHolds = new Set<string>();
  private readonly now: () => number;
  private readonly holdTtlMs: number;
  private nextHold = 1;
  private nextBooking = 1;

  constructor(opts: BookingOptions = {}) {
    this.now = opts.now ?? Date.now;
    this.holdTtlMs = opts.holdTtlMs ?? 5 * 60_000;
  }

  addShow(spec: ShowSpec): void {
    if (this.shows.has(spec.id)) throw new Error(`show ${spec.id} already exists`);
    if (!Number.isInteger(spec.rows) || spec.rows < 1 || spec.rows > 26) throw new RangeError('rows must be 1..26');
    if (!Number.isInteger(spec.seatsPerRow) || spec.seatsPerRow < 1) throw new RangeError('seatsPerRow must be >= 1');
    const seats = new Map<string, SeatState>();
    for (let r = 0; r < spec.rows; r++) {
      for (let n = 1; n <= spec.seatsPerRow; n++) {
        seats.set(`${String.fromCharCode(65 + r)}${n}`, { status: 'free', holdId: null, bookingId: null });
      }
    }
    this.shows.set(spec.id, { spec: { ...spec }, seats });
  }

  seatStatus(showId: string, seat: string): SeatStatus {
    const show = this.show(showId);
    this.expireHolds();
    const s = show.seats.get(seat);
    if (!s) throw new Error(`invalid seat ${seat}`);
    return s.status;
  }

  availableSeats(showId: string): string[] {
    const show = this.show(showId);
    this.expireHolds();
    return [...show.seats].filter(([, s]) => s.status === 'free').map(([id]) => id);
  }

  book(showId: string, userId: string, seats: string[]): Booking {
    const show = this.show(showId);
    this.claim(show, seats); // throws before changing anything
    return this.createBooking(show, userId, seats);
  }

  // ---------- L2 ----------

  hold(showId: string, userId: string, seats: string[]): Hold {
    const show = this.show(showId);
    this.claim(show, seats);
    const hold: Hold = { id: `H${this.nextHold++}`, showId, userId, seats: [...seats], expiresAt: this.now() + this.holdTtlMs };
    for (const seat of seats) {
      const s = show.seats.get(seat)!;
      s.status = 'held';
      s.holdId = hold.id;
    }
    this.holds.set(hold.id, hold);
    return { ...hold, seats: [...hold.seats] };
  }

  confirm(holdId: string): Booking {
    const hold = this.holds.get(holdId);
    // The hold may already have been released by lazy expiry; still report it as expired.
    if (!hold && this.expiredHolds.has(holdId)) throw new HoldExpiredError(holdId);
    if (!hold) throw new Error(`unknown hold ${holdId}`);
    if (this.now() >= hold.expiresAt) {
      this.expiredHolds.add(holdId);
      this.releaseHold(holdId);
      throw new HoldExpiredError(holdId);
    }
    this.holds.delete(holdId);
    return this.createBooking(this.show(hold.showId), hold.userId, hold.seats);
  }

  releaseHold(holdId: string): void {
    const hold = this.holds.get(holdId);
    if (!hold) throw new Error(`unknown hold ${holdId}`);
    this.holds.delete(holdId);
    const show = this.show(hold.showId);
    for (const seat of hold.seats) {
      const s = show.seats.get(seat)!;
      if (s.holdId === holdId) {
        s.status = 'free';
        s.holdId = null;
      }
    }
  }

  /**
   * Hold first, then pay, then confirm. The hold is taken synchronously before the first
   * await, so two concurrent checkouts for the same seat can't both get past it.
   */
  async checkout(
    showId: string,
    userId: string,
    seats: string[],
    pay: (amount: number) => Promise<boolean>,
  ): Promise<Booking> {
    const hold = this.hold(showId, userId, seats);
    let paid: boolean;
    try {
      paid = await pay(this.quote(showId, seats));
    } catch (err) {
      if (this.holds.has(hold.id)) this.releaseHold(hold.id);
      throw err;
    }
    if (!paid) {
      if (this.holds.has(hold.id)) this.releaseHold(hold.id);
      throw new Error('payment failed');
    }
    return this.confirm(hold.id);
  }

  // ---------- L3 ----------

  quote(showId: string, seats: string[]): number {
    const show = this.show(showId);
    return seats.reduce((sum, seat) => sum + this.seatPrice(show.spec, seat), 0);
  }

  cancel(bookingId: string): { refund: number } {
    const booking = this.bookings.get(bookingId);
    if (!booking) throw new Error(`unknown booking ${bookingId}`);
    if (booking.status === 'cancelled') throw new Error(`booking ${bookingId} already cancelled`);
    const show = this.show(booking.showId);
    const timeLeft = show.spec.startsAt - this.now();
    if (timeLeft <= 0) throw new Error('show has started');
    const share = timeLeft >= 24 * HOUR ? 1 : timeLeft >= 2 * HOUR ? 0.5 : 0;
    booking.status = 'cancelled';
    for (const seat of booking.seats) {
      const s = show.seats.get(seat)!;
      s.status = 'free';
      s.bookingId = null;
    }
    return { refund: Math.floor(booking.amount * share) };
  }

  getBooking(bookingId: string): Booking | undefined {
    const b = this.bookings.get(bookingId);
    return b ? { ...b, seats: [...b.seats] } : undefined;
  }

  // Validate the request and check every seat is free. Changes nothing.
  private claim(show: Show, seats: string[]): void {
    if (seats.length === 0) throw new RangeError('choose at least one seat');
    if (new Set(seats).size !== seats.length) throw new Error('duplicate seat in request');
    this.expireHolds();
    const taken: string[] = [];
    for (const seat of seats) {
      const s = show.seats.get(seat);
      if (!s) throw new Error(`invalid seat ${seat}`);
      if (s.status !== 'free') taken.push(seat);
    }
    if (taken.length > 0) throw new SeatUnavailableError(taken);
  }

  private createBooking(show: Show, userId: string, seats: string[]): Booking {
    const booking: Booking = {
      id: `B${this.nextBooking++}`,
      showId: show.spec.id,
      userId,
      seats: [...seats],
      amount: seats.reduce((sum, seat) => sum + this.seatPrice(show.spec, seat), 0),
      status: 'confirmed',
    };
    for (const seat of seats) {
      const s = show.seats.get(seat)!;
      s.status = 'booked';
      s.holdId = null;
      s.bookingId = booking.id;
    }
    this.bookings.set(booking.id, booking);
    return { ...booking, seats: [...booking.seats] };
  }

  private seatPrice(spec: ShowSpec, seat: string): number {
    const row = seat[0]!;
    const price = spec.basePrice + (spec.rowSurcharge?.[row] ?? 0);
    const matinee = new Date(spec.startsAt).getUTCHours() < 12;
    return matinee ? Math.round(price * 0.8) : price;
  }

  // Lazy expiry: release any hold whose time is up.
  private expireHolds(): void {
    const now = this.now();
    for (const hold of [...this.holds.values()]) {
      if (now >= hold.expiresAt) {
        this.expiredHolds.add(hold.id);
        this.releaseHold(hold.id);
      }
    }
  }

  private show(id: string): Show {
    const show = this.shows.get(id);
    if (!show) throw new Error(`unknown show ${id}`);
    return show;
  }
}
