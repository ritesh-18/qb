// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type BookingStatus = 'confirmed' | 'cancelled';

export interface Booking {
  id: string;
  roomId: string | null; // null = an overbooked reservation with no room yet (L3)
  type: string;
  guest: string;
  checkIn: string; // 'YYYY-MM-DD', first night
  checkOut: string; // 'YYYY-MM-DD', the guest leaves this morning (not a night)
  price: number;
  status: BookingStatus;
}

export class BookingConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookingConflictError';
  }
}

export class Hotel {
  constructor() {
    throw new Error('TODO: implement Hotel');
  }

  addRoom(id: string, type = 'standard'): void {
    throw new Error('TODO');
  }

  isAvailable(roomId: string, checkIn: string, checkOut: string): boolean {
    throw new Error('TODO');
  }

  availableRooms(checkIn: string, checkOut: string, type?: string): string[] {
    throw new Error('TODO');
  }

  book(roomId: string, guest: string, checkIn: string, checkOut: string): Booking {
    throw new Error('TODO');
  }

  getBooking(id: string): Booking {
    throw new Error('TODO');
  }

  // L2
  bookByType(type: string, guest: string, checkIn: string, checkOut: string): Booking {
    throw new Error('TODO');
  }

  availableCount(type: string, checkIn: string, checkOut: string): number {
    throw new Error('TODO');
  }

  // L3
  setBasePrice(type: string, pricePerNight: number): void {
    throw new Error('TODO');
  }

  setOverbooking(type: string, extra: number): void {
    throw new Error('TODO');
  }

  quote(type: string, checkIn: string, checkOut: string): number {
    throw new Error('TODO');
  }

  cancel(bookingId: string, today: string): { refund: number } {
    throw new Error('TODO');
  }

  unassignedBookings(): Booking[] {
    throw new Error('TODO');
  }
}
