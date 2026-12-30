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

const DAY_MS = 86_400_000;

/** 'YYYY-MM-DD' → whole days since 1970-01-01 (UTC, so no daylight-saving surprises). */
function toDay(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new RangeError(`bad date: ${date}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(y, mo - 1, d);
  const back = new Date(ms);
  // Date.UTC happily turns Feb 30 into Mar 2; reject that.
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) {
    throw new RangeError(`bad date: ${date}`);
  }
  return ms / DAY_MS;
}

interface Interval {
  start: number;
  end: number; // exclusive
  bookingId: string;
}

interface Room {
  id: string;
  type: string;
  intervals: Interval[]; // sorted by start, never overlapping
}

export class Hotel {
  private readonly rooms = new Map<string, Room>();
  private readonly bookings = new Map<string, Booking>();
  private readonly basePrice = new Map<string, number>();
  private readonly overbook = new Map<string, number>();
  /** type → day → number of confirmed bookings (with or without a room) for that night. */
  private readonly nightly = new Map<string, Map<number, number>>();
  private nextId = 1;

  addRoom(id: string, type = 'standard'): void {
    if (this.rooms.has(id)) throw new Error(`room ${id} already exists`);
    this.rooms.set(id, { id, type, intervals: [] });
    if (!this.nightly.has(type)) this.nightly.set(type, new Map());
  }

  isAvailable(roomId: string, checkIn: string, checkOut: string): boolean {
    const [s, e] = this.range(checkIn, checkOut);
    return this.free(this.room(roomId), s, e);
  }

  availableRooms(checkIn: string, checkOut: string, type?: string): string[] {
    const [s, e] = this.range(checkIn, checkOut);
    return [...this.rooms.values()]
      .filter((r) => (type === undefined || r.type === type) && this.free(r, s, e))
      .map((r) => r.id)
      .sort();
  }

  book(roomId: string, guest: string, checkIn: string, checkOut: string): Booking {
    const room = this.room(roomId);
    const [s, e] = this.range(checkIn, checkOut);
    if (!this.free(room, s, e)) throw new BookingConflictError(`room ${roomId} is taken for some of those nights`);
    return this.create(room.type, room, guest, checkIn, checkOut, s, e);
  }

  getBooking(id: string): Booking {
    const b = this.bookings.get(id);
    if (!b) throw new Error(`unknown booking ${id}`);
    return { ...b };
  }

  // ------------------------------------------------------------ L2

  bookByType(type: string, guest: string, checkIn: string, checkOut: string): Booking {
    this.requireType(type);
    const [s, e] = this.range(checkIn, checkOut);
    const roomId = this.availableRooms(checkIn, checkOut, type)[0];
    if (roomId) return this.create(type, this.rooms.get(roomId)!, guest, checkIn, checkOut, s, e);

    // L3: no single room is free for every night. Overbooking may still allow it.
    const limit = this.roomCount(type) + (this.overbook.get(type) ?? 0);
    const counts = this.nightly.get(type)!;
    for (let d = s; d < e; d++) {
      if ((counts.get(d) ?? 0) >= limit) throw new BookingConflictError(`no ${type} room for ${checkIn} to ${checkOut}`);
    }
    return this.create(type, null, guest, checkIn, checkOut, s, e);
  }

  availableCount(type: string, checkIn: string, checkOut: string): number {
    return this.availableRooms(checkIn, checkOut, type).length;
  }

  // ------------------------------------------------------------ L3

  setBasePrice(type: string, pricePerNight: number): void {
    if (!Number.isInteger(pricePerNight) || pricePerNight < 0) throw new RangeError('price must be a non-negative integer');
    this.basePrice.set(type, pricePerNight);
  }

  setOverbooking(type: string, extra: number): void {
    if (!Number.isInteger(extra) || extra < 0) throw new RangeError('extra must be a non-negative integer');
    this.overbook.set(type, extra);
  }

  /** Price per night rises with how full that night already is. */
  quote(type: string, checkIn: string, checkOut: string): number {
    this.requireType(type);
    const [s, e] = this.range(checkIn, checkOut);
    const base = this.basePrice.get(type) ?? 0;
    const rooms = this.roomCount(type);
    const counts = this.nightly.get(type)!;
    let total = 0;
    for (let d = s; d < e; d++) {
      const occupancy = (counts.get(d) ?? 0) / rooms;
      const multiplier = occupancy < 0.5 ? 1 : occupancy < 0.8 ? 1.25 : 1.5;
      total += Math.round(base * multiplier);
    }
    return total;
  }

  cancel(bookingId: string, today: string): { refund: number } {
    const b = this.bookings.get(bookingId);
    if (!b) throw new Error(`unknown booking ${bookingId}`);
    if (b.status === 'cancelled') throw new Error(`booking ${bookingId} is already cancelled`);
    const daysBefore = toDay(b.checkIn) - toDay(today);
    const pct = daysBefore >= 7 ? 100 : daysBefore >= 1 ? 50 : 0;
    b.status = 'cancelled';
    const [s, e] = [toDay(b.checkIn), toDay(b.checkOut)];
    const counts = this.nightly.get(b.type)!;
    for (let d = s; d < e; d++) counts.set(d, counts.get(d)! - 1);
    if (b.roomId) {
      const room = this.rooms.get(b.roomId)!;
      room.intervals = room.intervals.filter((iv) => iv.bookingId !== b.id);
      this.assignWaiting(b.type);
    }
    return { refund: Math.floor((b.price * pct) / 100) };
  }

  unassignedBookings(): Booking[] {
    return [...this.bookings.values()].filter((b) => b.status === 'confirmed' && b.roomId === null).map((b) => ({ ...b }));
  }

  // ------------------------------------------------------------ internals

  private room(id: string): Room {
    const r = this.rooms.get(id);
    if (!r) throw new Error(`unknown room ${id}`);
    return r;
  }

  private requireType(type: string): void {
    if (this.roomCount(type) === 0) throw new Error(`unknown room type ${type}`);
  }

  private roomCount(type: string): number {
    let n = 0;
    for (const r of this.rooms.values()) if (r.type === type) n++;
    return n;
  }

  private range(checkIn: string, checkOut: string): [number, number] {
    const s = toDay(checkIn);
    const e = toDay(checkOut);
    if (e <= s) throw new RangeError('checkOut must be after checkIn');
    return [s, e];
  }

  /** Index of the first interval whose start is >= `day`. */
  private lowerBound(list: Interval[], day: number): number {
    let lo = 0;
    let hi = list.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid]!.start < day) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  /**
   * [s, e) is free if the last interval that starts before e ends at or before s.
   * Intervals never overlap, so their ends are sorted too: that one check is enough. O(log n).
   */
  private free(room: Room, s: number, e: number): boolean {
    const i = this.lowerBound(room.intervals, e);
    const prev = room.intervals[i - 1];
    return !prev || prev.end <= s;
  }

  private create(type: string, room: Room | null, guest: string, checkIn: string, checkOut: string, s: number, e: number): Booking {
    const price = this.quote(type, checkIn, checkOut); // priced before this booking counts
    const booking: Booking = { id: `B${this.nextId++}`, roomId: room?.id ?? null, type, guest, checkIn, checkOut, price, status: 'confirmed' };
    this.bookings.set(booking.id, booking);
    if (room) room.intervals.splice(this.lowerBound(room.intervals, s), 0, { start: s, end: e, bookingId: booking.id });
    const counts = this.nightly.get(type)!;
    for (let d = s; d < e; d++) counts.set(d, (counts.get(d) ?? 0) + 1);
    return { ...booking };
  }

  /** After a cancellation, give freed rooms to overbooked guests, oldest booking first. */
  private assignWaiting(type: string): void {
    for (const b of this.bookings.values()) {
      if (b.type !== type || b.status !== 'confirmed' || b.roomId !== null) continue;
      const [s, e] = [toDay(b.checkIn), toDay(b.checkOut)];
      const roomId = [...this.rooms.values()].filter((r) => r.type === type && this.free(r, s, e)).map((r) => r.id).sort()[0];
      if (!roomId) continue;
      const room = this.rooms.get(roomId)!;
      room.intervals.splice(this.lowerBound(room.intervals, s), 0, { start: s, end: e, bookingId: b.id });
      b.roomId = roomId;
    }
  }
}
