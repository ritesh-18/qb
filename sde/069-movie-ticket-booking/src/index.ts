// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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

// L2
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

// L2
export class HoldExpiredError extends Error {
  constructor(holdId: string) {
    super(`hold ${holdId} has expired`);
    this.name = 'HoldExpiredError';
  }
}

export class BookingService {
  constructor(opts: BookingOptions = {}) {
    throw new Error('TODO: implement BookingService');
  }

  addShow(spec: ShowSpec): void {
    throw new Error('TODO');
  }

  seatStatus(showId: string, seat: string): SeatStatus {
    throw new Error('TODO');
  }

  availableSeats(showId: string): string[] {
    throw new Error('TODO');
  }

  book(showId: string, userId: string, seats: string[]): Booking {
    throw new Error('TODO');
  }

  getBooking(bookingId: string): Booking | undefined {
    throw new Error('TODO');
  }

  // L2
  hold(showId: string, userId: string, seats: string[]): Hold {
    throw new Error('TODO');
  }

  confirm(holdId: string): Booking {
    throw new Error('TODO');
  }

  releaseHold(holdId: string): void {
    throw new Error('TODO');
  }

  async checkout(
    showId: string,
    userId: string,
    seats: string[],
    pay: (amount: number) => Promise<boolean>,
  ): Promise<Booking> {
    throw new Error('TODO');
  }

  // L3
  quote(showId: string, seats: string[]): number {
    throw new Error('TODO');
  }

  cancel(bookingId: string): { refund: number } {
    throw new Error('TODO');
  }
}
