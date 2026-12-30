import { describe, it, expect, beforeEach } from 'vitest';
import { Library, NotAvailableError, LimitError, DAY } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

let clock: ReturnType<typeof fakeClock>;
let lib: Library;

beforeEach(() => {
  clock = fakeClock(1_000);
  lib = new Library({ now: clock.now });
  lib.addBook({ isbn: 'g1', title: 'Godaan', author: 'Munshi Premchand' });
  lib.addBook({ isbn: 'tg', title: 'The Guide', author: 'R. K. Narayan' });
  lib.addBook({ isbn: 'md', title: 'Malgudi Days', author: 'R. K. Narayan' });
  lib.addMember('asha');
  lib.addMember('ravi');
  lib.addMember('meera', 'premium');
});

describe('L1 · books, copies, borrow and return', () => {
  it('numbers copies per book and borrows the lowest free copy', () => {
    expect(lib.addCopy('g1')).toBe('g1-1');
    expect(lib.addCopy('g1')).toBe('g1-2');
    expect(lib.available('g1')).toBe(2);
    const loan = lib.borrow('asha', 'g1');
    expect(loan).toEqual({ copyId: 'g1-1', isbn: 'g1', memberId: 'asha', borrowedAt: 1_000, dueAt: 1_000 + 14 * DAY });
    expect(lib.available('g1')).toBe(1);
    expect(lib.loansOf('asha')).toEqual([loan]);
  });

  it('throws NotAvailableError when every copy is out', () => {
    lib.addCopy('tg');
    lib.borrow('asha', 'tg');
    expect(() => lib.borrow('ravi', 'tg')).toThrow(NotAvailableError);
  });

  it('a returned copy can be borrowed again', () => {
    lib.addCopy('tg');
    lib.borrow('asha', 'tg');
    expect(lib.returnCopy('tg-1')).toEqual({ fine: 0 });
    expect(lib.available('tg')).toBe(1);
    expect(lib.borrow('ravi', 'tg').copyId).toBe('tg-1');
    expect(lib.loansOf('asha')).toEqual([]);
  });

  it('rejects unknown books, members and copies, and bad returns', () => {
    lib.addCopy('g1');
    expect(() => lib.borrow('nobody', 'g1')).toThrow(/unknown member/);
    expect(() => lib.borrow('asha', 'zzz')).toThrow(/unknown book/);
    expect(() => lib.addCopy('zzz')).toThrow(/unknown book/);
    expect(() => lib.returnCopy('g1-9')).toThrow(/unknown copy/);
    expect(() => lib.returnCopy('g1-1')).toThrow(/not on loan/);
    expect(() => lib.addBook({ isbn: 'g1', title: 'x', author: 'y' })).toThrow(/already exists/);
  });

  it('a member cannot borrow two copies of the same book', () => {
    lib.addCopy('g1');
    lib.addCopy('g1');
    lib.borrow('asha', 'g1');
    expect(() => lib.borrow('asha', 'g1')).toThrow(/already borrowed/);
  });
});

describe('L2 · holds, due dates and fines', () => {
  it('holds form a FIFO queue and are only allowed when nothing is free', () => {
    lib.addCopy('tg');
    expect(() => lib.placeHold('ravi', 'tg')).toThrow(/available/);
    lib.borrow('asha', 'tg');
    expect(lib.placeHold('ravi', 'tg')).toBe(1);
    expect(lib.placeHold('meera', 'tg')).toBe(2);
    expect(() => lib.placeHold('ravi', 'tg')).toThrow(/hold exists/);
    expect(() => lib.placeHold('asha', 'tg')).toThrow(/already borrowed/);
    expect(lib.holdsFor('tg')).toEqual(['ravi', 'meera']);
  });

  it('a returned copy is reserved for the first person in the queue', () => {
    lib.addCopy('tg');
    lib.borrow('asha', 'tg');
    lib.placeHold('ravi', 'tg');
    lib.placeHold('meera', 'tg');
    expect(lib.returnCopy('tg-1')).toEqual({ fine: 0, reservedFor: 'ravi' });
    expect(lib.available('tg')).toBe(0);
    expect(() => lib.borrow('meera', 'tg')).toThrow(NotAvailableError);
    expect(lib.borrow('ravi', 'tg').copyId).toBe('tg-1');
    expect(lib.holdsFor('tg')).toEqual(['meera']);
  });

  it('a new copy also goes to the holds queue first', () => {
    lib.addCopy('md');
    lib.borrow('asha', 'md');
    lib.placeHold('ravi', 'md');
    lib.addCopy('md');
    expect(lib.available('md')).toBe(0);
    expect(lib.borrow('ravi', 'md').copyId).toBe('md-2');
  });

  it('charges a fine for each started day late', () => {
    lib.addCopy('g1');
    lib.borrow('asha', 'g1');
    clock.advance(14 * DAY); // exactly on the due date
    expect(lib.returnCopy('g1-1').fine).toBe(0);
    lib.borrow('asha', 'g1');
    clock.advance(16 * DAY + 1); // 2 days and 1 ms late → 3 days
    expect(lib.returnCopy('g1-1').fine).toBe(30);
    expect(lib.finesOwed('asha')).toBe(30);
    expect(lib.payFine('asha', 20)).toBe(10);
    expect(() => lib.payFine('asha', 50)).toThrow(RangeError);
  });

  it('respects custom loan length and fine rate', () => {
    const c = fakeClock();
    const l = new Library({ now: c.now, loanDays: 7, finePerDay: 5 });
    l.addBook({ isbn: 'w', title: 'Wings of Fire', author: 'A. P. J. Abdul Kalam' });
    l.addCopy('w');
    l.addMember('x');
    expect(l.borrow('x', 'w').dueAt).toBe(7 * DAY);
    c.advance(10 * DAY);
    expect(l.returnCopy('w-1').fine).toBe(15);
  });
});

describe('L3 · tiers, search and overdue report', () => {
  it('limits loans by tier', () => {
    for (const isbn of ['g1', 'tg', 'md']) lib.addCopy(isbn);
    lib.borrow('asha', 'g1');
    lib.borrow('asha', 'tg');
    expect(() => lib.borrow('asha', 'md')).toThrow(LimitError);
    lib.returnCopy('g1-1');
    expect(lib.borrow('asha', 'md').copyId).toBe('md-1');
  });

  it('premium members get a higher limit, and limits are configurable', () => {
    for (const isbn of ['g1', 'tg', 'md']) lib.addCopy(isbn);
    for (const isbn of ['g1', 'tg', 'md']) lib.borrow('meera', isbn);
    expect(lib.loansOf('meera')).toHaveLength(3);

    const strict = new Library({ limits: { basic: 1, premium: 1 } });
    strict.addBook({ isbn: 'a', title: 'A', author: 'X' });
    strict.addBook({ isbn: 'b', title: 'B', author: 'X' });
    strict.addCopy('a');
    strict.addCopy('b');
    strict.addMember('p', 'premium');
    strict.borrow('p', 'a');
    expect(() => strict.borrow('p', 'b')).toThrow(LimitError);
  });

  it('searches by title and author, case-insensitive, sorted by title', () => {
    expect(lib.search({ author: 'narayan' }).map((b) => b.title)).toEqual(['Malgudi Days', 'The Guide']);
    expect(lib.search({ title: 'GOD' }).map((b) => b.isbn)).toEqual(['g1']);
    expect(lib.search({ title: 'guide', author: 'premchand' })).toEqual([]);
    expect(lib.search({})).toHaveLength(3);
  });

  it('reports overdue loans, most overdue first', () => {
    for (const isbn of ['g1', 'tg', 'md']) lib.addCopy(isbn);
    lib.borrow('asha', 'g1');
    clock.advance(2 * DAY);
    lib.borrow('ravi', 'tg');
    lib.borrow('meera', 'md');
    expect(lib.overdueReport()).toEqual([]);
    clock.advance(14 * DAY + 1);
    expect(lib.overdueReport()).toEqual([
      { memberId: 'asha', copyId: 'g1-1', title: 'Godaan', daysOverdue: 3 },
      { memberId: 'meera', copyId: 'md-1', title: 'Malgudi Days', daysOverdue: 1 },
      { memberId: 'ravi', copyId: 'tg-1', title: 'The Guide', daysOverdue: 1 },
    ]);
  });
});
