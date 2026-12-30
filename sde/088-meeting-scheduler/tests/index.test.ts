import { describe, it, expect, beforeEach } from 'vitest';
import { MeetingScheduler, ConflictError, mergeIntervals, minRooms } from '../src/index';

// Times are minutes from midnight: 540 = 09:00, 600 = 10:00, and so on.
let s: MeetingScheduler;
beforeEach(() => {
  s = new MeetingScheduler();
  s.addRoom('everest');
  s.addRoom('k2');
});

describe('L1 · book rooms without overlap', () => {
  it('books and lists a room sorted by start time', () => {
    s.book({ id: 'b', roomId: 'everest', start: 660, end: 720 });
    const a = s.book({ id: 'a', roomId: 'everest', start: 540, end: 600, attendees: ['ana'] });
    expect(a).toEqual({ id: 'a', roomId: 'everest', start: 540, end: 600, attendees: ['ana'] });
    expect(s.bookings('everest').map((x) => x.id)).toEqual(['a', 'b']);
    expect(s.bookings('k2')).toEqual([]);
  });

  it('rejects an overlap with ConflictError, but back-to-back meetings are fine', () => {
    s.book({ id: 'a', roomId: 'everest', start: 540, end: 600 });
    expect(() => s.book({ id: 'x', roomId: 'everest', start: 570, end: 630 })).toThrow(ConflictError);
    expect(() => s.book({ id: 'y', roomId: 'everest', start: 500, end: 700 })).toThrow(/conflicts with booking a/);
    expect(() => s.book({ id: 'z', roomId: 'everest', start: 600, end: 660 })).not.toThrow();
    expect(() => s.book({ id: 'w', roomId: 'everest', start: 480, end: 540 })).not.toThrow();
  });

  it('validates times, rooms and ids', () => {
    expect(() => s.book({ id: 'a', roomId: 'everest', start: 600, end: 600 })).toThrow(RangeError);
    expect(() => s.book({ id: 'a', roomId: 'mars', start: 1, end: 2 })).toThrow(/unknown room/);
    expect(() => s.addRoom('k2')).toThrow(/already exists/);
    s.book({ id: 'a', roomId: 'everest', start: 1, end: 2 });
    expect(() => s.book({ id: 'a', roomId: 'k2', start: 1, end: 2 })).toThrow(/duplicate/);
  });

  it('cancel frees the slot', () => {
    s.book({ id: 'a', roomId: 'everest', start: 540, end: 600 });
    expect(s.cancel('a')).toBe(true);
    expect(s.cancel('a')).toBe(false);
    expect(() => s.book({ id: 'b', roomId: 'everest', start: 540, end: 600 })).not.toThrow();
  });

  it('findRoom returns the first free room, or null', () => {
    s.book({ id: 'a', roomId: 'everest', start: 540, end: 600 });
    expect(s.findRoom(570, 630)).toBe('k2');
    expect(s.findRoom(600, 660)).toBe('everest');
    s.book({ id: 'b', roomId: 'k2', start: 540, end: 660 });
    expect(s.findRoom(550, 560)).toBeNull();
  });
});

describe('L2 · free slots for all attendees', () => {
  it('mergeIntervals merges overlapping and touching intervals', () => {
    expect(mergeIntervals([{ start: 5, end: 8 }, { start: 1, end: 3 }, { start: 2, end: 4 }, { start: 8, end: 9 }])).toEqual([
      { start: 1, end: 4 },
      { start: 5, end: 9 },
    ]);
    expect(mergeIntervals([])).toEqual([]);
  });

  it('finds gaps when every attendee is free, across rooms', () => {
    s.book({ id: 'a', roomId: 'everest', start: 540, end: 600, attendees: ['ana', 'ben'] });
    s.book({ id: 'b', roomId: 'k2', start: 630, end: 690, attendees: ['ben'] });
    s.book({ id: 'c', roomId: 'everest', start: 660, end: 720, attendees: ['cy'] });
    s.book({ id: 'd', roomId: 'k2', start: 700, end: 760, attendees: ['dev'] }); // not invited
    expect(s.freeSlots(['ana', 'ben', 'cy'], { start: 540, end: 780 }, 30)).toEqual([
      { start: 600, end: 630 },
      { start: 720, end: 780 },
    ]);
  });

  it('drops gaps shorter than the minimum and clips meetings to the window', () => {
    s.book({ id: 'a', roomId: 'everest', start: 500, end: 560, attendees: ['ana'] });
    s.book({ id: 'b', roomId: 'k2', start: 580, end: 700, attendees: ['ana'] });
    expect(s.freeSlots(['ana'], { start: 540, end: 720 }, 30)).toEqual([]);
    expect(s.freeSlots(['ana'], { start: 540, end: 720 }, 20)).toEqual([
      { start: 560, end: 580 },
      { start: 700, end: 720 },
    ]);
  });

  it('with no meetings the whole window is free; invalid input throws', () => {
    expect(s.freeSlots(['nobody'], { start: 0, end: 60 }, 60)).toEqual([{ start: 0, end: 60 }]);
    expect(() => s.freeSlots(['ana'], { start: 60, end: 0 }, 10)).toThrow(RangeError);
    expect(() => s.freeSlots(['ana'], { start: 0, end: 60 }, 0)).toThrow(RangeError);
  });
});

describe('L3 · recurring meetings and minimum rooms', () => {
  const DAY = 1440;

  it('books every occurrence except the skipped ones', () => {
    const booked = s.bookRecurring({ id: 'standup', roomId: 'k2', start: 600, end: 615, everyMs: DAY, count: 5, skip: [2] });
    expect(booked.map((b) => [b.id, b.start])).toEqual([
      ['standup#0', 600],
      ['standup#1', 600 + DAY],
      ['standup#3', 600 + 3 * DAY],
      ['standup#4', 600 + 4 * DAY],
    ]);
    // the skipped day is free
    expect(() => s.book({ id: 'offsite', roomId: 'k2', start: 600 + 2 * DAY, end: 700 + 2 * DAY })).not.toThrow();
  });

  it('is all-or-nothing when one occurrence clashes', () => {
    s.book({ id: 'review', roomId: 'k2', start: 600 + 3 * DAY, end: 660 + 3 * DAY });
    expect(() => s.bookRecurring({ id: 'standup', roomId: 'k2', start: 600, end: 615, everyMs: DAY, count: 5 })).toThrow(ConflictError);
    expect(s.bookings('k2').map((b) => b.id)).toEqual(['review']);
    expect(() => s.bookRecurring({ id: 'bad', roomId: 'k2', start: 0, end: 60, everyMs: 30, count: 2 })).toThrow(RangeError);
  });

  it('cancels one occurrence, or the whole series', () => {
    s.bookRecurring({ id: 'sync', roomId: 'everest', start: 0, end: 30, everyMs: 100, count: 3 });
    expect(s.cancelOccurrence('sync', 1)).toBe(true);
    expect(s.cancelOccurrence('sync', 1)).toBe(false);
    expect(s.cancelOccurrence('nope', 0)).toBe(false);
    expect(s.bookings('everest').map((b) => b.id)).toEqual(['sync#0', 'sync#2']);
    expect(s.cancel('sync')).toBe(true);
    expect(s.bookings('everest')).toEqual([]);
  });

  it('minRooms counts the peak number of overlapping meetings', () => {
    expect(minRooms([])).toBe(0);
    expect(minRooms([{ start: 0, end: 30 }, { start: 5, end: 10 }, { start: 15, end: 20 }])).toBe(2);
    expect(minRooms([{ start: 1, end: 5 }, { start: 2, end: 6 }, { start: 3, end: 7 }, { start: 8, end: 9 }])).toBe(3);
  });

  it('minRooms reuses a room that frees up exactly when the next meeting starts', () => {
    expect(minRooms([{ start: 0, end: 10 }, { start: 10, end: 20 }, { start: 20, end: 30 }])).toBe(1);
    expect(() => minRooms([{ start: 5, end: 5 }])).toThrow(RangeError);
  });
});
