export type Tier = 'basic' | 'premium';

export interface Book {
  isbn: string;
  title: string;
  author: string;
}

export interface Loan {
  copyId: string;
  isbn: string;
  memberId: string;
  borrowedAt: number;
  dueAt: number;
}

export interface ReturnResult {
  fine: number;
  reservedFor?: string; // L2: member at the head of the holds queue
}

export interface OverdueRow {
  memberId: string;
  copyId: string;
  title: string;
  daysOverdue: number;
}

export interface LibraryOptions {
  now?: () => number;
  loanDays?: number; // default 14
  finePerDay?: number; // default 10
  limits?: Record<Tier, number>; // L3, default { basic: 2, premium: 5 }
}

export class NotAvailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotAvailableError';
  }
}

export class LimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LimitError';
  }
}

export const DAY = 86_400_000;

type CopyStatus = 'available' | 'loaned' | 'reserved';

interface Copy {
  id: string;
  isbn: string;
  status: CopyStatus;
  reservedFor: string | null;
  loan: Loan | null;
}

interface Member {
  id: string;
  tier: Tier;
  fines: number;
}

export class Library {
  private readonly books = new Map<string, Book>();
  private readonly copies = new Map<string, Copy>();
  private readonly copiesByBook = new Map<string, Copy[]>();
  private readonly members = new Map<string, Member>();
  private readonly holds = new Map<string, string[]>(); // isbn → FIFO of member ids
  private readonly now: () => number;
  private readonly loanMs: number;
  private readonly finePerDay: number;
  private readonly limits: Record<Tier, number>;

  constructor(opts: LibraryOptions = {}) {
    this.now = opts.now ?? Date.now;
    this.loanMs = (opts.loanDays ?? 14) * DAY;
    this.finePerDay = opts.finePerDay ?? 10;
    this.limits = opts.limits ?? { basic: 2, premium: 5 };
  }

  addBook(book: Book): void {
    if (this.books.has(book.isbn)) throw new Error(`book ${book.isbn} already exists`);
    this.books.set(book.isbn, { ...book });
    this.copiesByBook.set(book.isbn, []);
    this.holds.set(book.isbn, []);
  }

  addCopy(isbn: string): string {
    const list = this.copiesOf(isbn);
    const copy: Copy = { id: `${isbn}-${list.length + 1}`, isbn, status: 'available', reservedFor: null, loan: null };
    list.push(copy);
    this.copies.set(copy.id, copy);
    this.assignToNextHold(copy);
    return copy.id;
  }

  addMember(id: string, tier: Tier = 'basic'): void {
    if (this.members.has(id)) throw new Error(`member ${id} already exists`);
    this.members.set(id, { id, tier, fines: 0 });
  }

  borrow(memberId: string, isbn: string): Loan {
    const member = this.member(memberId);
    const list = this.copiesOf(isbn);
    if (list.some((c) => c.loan?.memberId === memberId)) throw new Error(`${memberId} already borrowed ${isbn}`);
    const limit = this.limits[member.tier];
    if (this.loansOf(memberId).length >= limit) throw new LimitError(`${member.tier} members can borrow ${limit} books`);

    // A copy held for this member wins; otherwise the lowest-numbered free copy.
    const copy =
      list.find((c) => c.status === 'reserved' && c.reservedFor === memberId) ??
      list.find((c) => c.status === 'available');
    if (!copy) throw new NotAvailableError(`no copy of ${isbn} available`);

    const borrowedAt = this.now();
    const loan: Loan = { copyId: copy.id, isbn, memberId, borrowedAt, dueAt: borrowedAt + this.loanMs };
    copy.status = 'loaned';
    copy.reservedFor = null;
    copy.loan = loan;
    return { ...loan };
  }

  returnCopy(copyId: string): ReturnResult {
    const copy = this.copies.get(copyId);
    if (!copy) throw new Error(`unknown copy ${copyId}`);
    if (!copy.loan) throw new Error(`copy ${copyId} is not on loan`);
    const late = this.now() - copy.loan.dueAt;
    const fine = late > 0 ? Math.ceil(late / DAY) * this.finePerDay : 0;
    this.members.get(copy.loan.memberId)!.fines += fine;

    copy.loan = null;
    copy.status = 'available';
    this.assignToNextHold(copy);
    const result: ReturnResult = { fine };
    if (copy.reservedFor) result.reservedFor = copy.reservedFor;
    return result;
  }

  available(isbn: string): number {
    return this.copiesOf(isbn).filter((c) => c.status === 'available').length;
  }

  loansOf(memberId: string): Loan[] {
    this.member(memberId);
    const loans: Loan[] = [];
    for (const c of this.copies.values()) if (c.loan?.memberId === memberId) loans.push({ ...c.loan });
    return loans;
  }

  // ---------- L2 ----------

  placeHold(memberId: string, isbn: string): number {
    this.member(memberId);
    const queue = this.holdsQueue(isbn);
    if (this.available(isbn) > 0) throw new Error(`${isbn} is available, borrow it instead`);
    if (this.copiesOf(isbn).some((c) => c.loan?.memberId === memberId)) {
      throw new Error(`${memberId} already borrowed ${isbn}`);
    }
    if (queue.includes(memberId)) throw new Error(`hold exists for ${memberId}`);
    queue.push(memberId);
    return queue.length;
  }

  holdsFor(isbn: string): string[] {
    return [...this.holdsQueue(isbn)];
  }

  finesOwed(memberId: string): number {
    return this.member(memberId).fines;
  }

  payFine(memberId: string, amount: number): number {
    const member = this.member(memberId);
    if (!(amount > 0) || amount > member.fines) throw new RangeError('invalid payment amount');
    member.fines -= amount;
    return member.fines;
  }

  // ---------- L3 ----------

  search(query: { title?: string; author?: string }): Book[] {
    const title = query.title?.toLowerCase();
    const author = query.author?.toLowerCase();
    return [...this.books.values()]
      .filter((b) => (!title || b.title.toLowerCase().includes(title)) && (!author || b.author.toLowerCase().includes(author)))
      .sort((a, b) => a.title.localeCompare(b.title) || a.isbn.localeCompare(b.isbn))
      .map((b) => ({ ...b }));
  }

  overdueReport(): OverdueRow[] {
    const now = this.now();
    const rows: OverdueRow[] = [];
    for (const c of this.copies.values()) {
      if (c.loan && now > c.loan.dueAt) {
        rows.push({
          memberId: c.loan.memberId,
          copyId: c.id,
          title: this.books.get(c.isbn)!.title,
          daysOverdue: Math.ceil((now - c.loan.dueAt) / DAY),
        });
      }
    }
    return rows.sort((a, b) => b.daysOverdue - a.daysOverdue || a.copyId.localeCompare(b.copyId));
  }

  private assignToNextHold(copy: Copy): void {
    const queue = this.holds.get(copy.isbn)!;
    const next = queue.shift();
    if (next !== undefined) {
      copy.status = 'reserved';
      copy.reservedFor = next;
    } else {
      copy.reservedFor = null;
    }
  }

  private copiesOf(isbn: string): Copy[] {
    const list = this.copiesByBook.get(isbn);
    if (!list) throw new Error(`unknown book ${isbn}`);
    return list;
  }

  private holdsQueue(isbn: string): string[] {
    this.copiesOf(isbn);
    return this.holds.get(isbn)!;
  }

  private member(id: string): Member {
    const m = this.members.get(id);
    if (!m) throw new Error(`unknown member ${id}`);
    return m;
  }
}
