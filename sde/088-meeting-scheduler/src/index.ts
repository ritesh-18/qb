// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** Half-open interval [start, end): a meeting ending at 10 doesn't clash with one starting at 10. */
export interface Interval {
  start: number;
  end: number;
}

export interface Booking extends Interval {
  id: string;
  roomId: string;
  attendees: string[];
}

export interface BookingRequest extends Interval {
  id: string;
  roomId: string;
  attendees?: string[];
}

// L3
export interface RecurringRequest extends BookingRequest {
  everyMs: number;
  count: number;
  skip?: number[]; // occurrence indexes to leave out (exceptions)
}

export class ConflictError extends Error {
  constructor(readonly conflictWith: string) {
    super(`conflicts with booking ${conflictWith}`);
    this.name = 'ConflictError';
  }
}

// L2: sort and merge overlapping or touching intervals.
export function mergeIntervals(intervals: Interval[]): Interval[] {
  throw new Error('TODO');
}

// L3: the minimum number of rooms needed so no two intervals share a room.
export function minRooms(intervals: Interval[]): number {
  throw new Error('TODO');
}

export class MeetingScheduler {
  constructor() {
    throw new Error('TODO: implement MeetingScheduler');
  }

  // L1
  addRoom(roomId: string): void {
    throw new Error('TODO');
  }

  book(req: BookingRequest): Booking {
    throw new Error('TODO');
  }

  cancel(id: string): boolean {
    throw new Error('TODO');
  }

  bookings(roomId: string): Booking[] {
    throw new Error('TODO');
  }

  findRoom(start: number, end: number): string | null {
    throw new Error('TODO');
  }

  // L2
  freeSlots(attendees: string[], window: Interval, minDuration: number): Interval[] {
    throw new Error('TODO');
  }

  // L3
  bookRecurring(req: RecurringRequest): Booking[] {
    throw new Error('TODO');
  }

  cancelOccurrence(seriesId: string, index: number): boolean {
    throw new Error('TODO');
  }
}
