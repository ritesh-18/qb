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

const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;

function checkInterval(i: Interval): void {
  if (!Number.isFinite(i.start) || !Number.isFinite(i.end) || i.start >= i.end) {
    throw new RangeError('start must be before end');
  }
}

/** Sort, then merge overlapping or touching intervals. */
export function mergeIntervals(intervals: Interval[]): Interval[] {
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ start: i.start, end: i.end });
  }
  return out;
}

/**
 * Sweep line: +1 at each start, -1 at each end. At equal times, ends go first,
 * because a room freed at 10 can be reused by a meeting starting at 10.
 */
export function minRooms(intervals: Interval[]): number {
  const events: Array<[number, number]> = [];
  for (const i of intervals) {
    checkInterval(i);
    events.push([i.start, 1], [i.end, -1]);
  }
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let open = 0;
  let peak = 0;
  for (const [, delta] of events) {
    open += delta;
    peak = Math.max(peak, open);
  }
  return peak;
}

export class MeetingScheduler {
  private readonly rooms = new Map<string, Booking[]>(); // each list sorted by start
  private readonly byId = new Map<string, Booking>();
  private readonly series = new Map<string, string[]>(); // series id -> occurrence ids

  // ---------- L1 ----------

  addRoom(roomId: string): void {
    if (this.rooms.has(roomId)) throw new Error(`room ${roomId} already exists`);
    this.rooms.set(roomId, []);
  }

  book(req: BookingRequest): Booking {
    const list = this.validate(req);
    const clash = list.find((b) => overlaps(b, req));
    if (clash) throw new ConflictError(clash.id);
    return this.insert(req);
  }

  cancel(id: string): boolean {
    const occurrences = this.series.get(id);
    if (occurrences) {
      this.series.delete(id);
      let removed = false;
      for (const occ of occurrences) removed = this.remove(occ) || removed;
      return removed;
    }
    return this.remove(id);
  }

  bookings(roomId: string): Booking[] {
    const list = this.rooms.get(roomId);
    if (!list) throw new Error(`unknown room ${roomId}`);
    return list.map((b) => ({ ...b, attendees: [...b.attendees] }));
  }

  /** First room (in the order rooms were added) that is free for the whole interval. */
  findRoom(start: number, end: number): string | null {
    checkInterval({ start, end });
    for (const [roomId, list] of this.rooms) {
      if (!list.some((b) => overlaps(b, { start, end }))) return roomId;
    }
    return null;
  }

  // ---------- L2 ----------

  /** Gaps of at least `minDuration` inside `window` when none of the attendees has a meeting. */
  freeSlots(attendees: string[], window: Interval, minDuration: number): Interval[] {
    checkInterval(window);
    if (!(minDuration > 0)) throw new RangeError('minDuration must be > 0');
    const who = new Set(attendees);
    const busy = mergeIntervals(
      [...this.byId.values()]
        .filter((b) => b.attendees.some((a) => who.has(a)) && overlaps(b, window))
        .map((b) => ({ start: Math.max(b.start, window.start), end: Math.min(b.end, window.end) })),
    );
    const free: Interval[] = [];
    let cursor = window.start;
    for (const b of busy) {
      if (b.start - cursor >= minDuration) free.push({ start: cursor, end: b.start });
      cursor = Math.max(cursor, b.end);
    }
    if (window.end - cursor >= minDuration) free.push({ start: cursor, end: window.end });
    return free;
  }

  // ---------- L3 ----------

  /** All-or-nothing: if any occurrence clashes, nothing is booked. */
  bookRecurring(req: RecurringRequest): Booking[] {
    const list = this.validate(req);
    if (this.series.has(req.id)) throw new Error(`duplicate booking id ${req.id}`);
    if (!Number.isInteger(req.count) || req.count < 1) throw new RangeError('count must be >= 1');
    if (!(req.everyMs >= req.end - req.start)) throw new RangeError('occurrences would overlap each other');
    const skip = new Set(req.skip ?? []);
    const planned: BookingRequest[] = [];
    for (let i = 0; i < req.count; i++) {
      if (skip.has(i)) continue;
      const shift = i * req.everyMs;
      const occ = { ...req, id: `${req.id}#${i}`, start: req.start + shift, end: req.end + shift };
      if (this.byId.has(occ.id)) throw new Error(`duplicate booking id ${occ.id}`);
      const clash = list.find((b) => overlaps(b, occ));
      if (clash) throw new ConflictError(clash.id);
      planned.push(occ);
    }
    const booked = planned.map((p) => this.insert(p));
    this.series.set(
      req.id,
      booked.map((b) => b.id),
    );
    return booked.map((b) => ({ ...b, attendees: [...b.attendees] }));
  }

  cancelOccurrence(seriesId: string, index: number): boolean {
    if (!this.series.has(seriesId)) return false;
    return this.remove(`${seriesId}#${index}`);
  }

  // ---------- internals ----------

  private validate(req: BookingRequest): Booking[] {
    checkInterval(req);
    const list = this.rooms.get(req.roomId);
    if (!list) throw new Error(`unknown room ${req.roomId}`);
    if (this.byId.has(req.id) || this.series.has(req.id)) throw new Error(`duplicate booking id ${req.id}`);
    return list;
  }

  private insert(req: BookingRequest): Booking {
    const booking: Booking = {
      id: req.id,
      roomId: req.roomId,
      start: req.start,
      end: req.end,
      attendees: [...(req.attendees ?? [])],
    };
    const list = this.rooms.get(req.roomId)!;
    let i = list.length;
    while (i > 0 && list[i - 1]!.start > booking.start) i--;
    list.splice(i, 0, booking);
    this.byId.set(booking.id, booking);
    return { ...booking, attendees: [...booking.attendees] };
  }

  private remove(id: string): boolean {
    const b = this.byId.get(id);
    if (!b) return false;
    this.byId.delete(id);
    const list = this.rooms.get(b.roomId)!;
    list.splice(list.indexOf(b), 1);
    return true;
  }
}
