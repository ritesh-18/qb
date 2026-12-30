# 068 · Library Management (LLD)

**Topic:** low-level design, domain modelling, queues, time-based rules · **Asked at:** LLD rounds at Amazon, Flipkart, Atlassian, Thoughtworks, Zoho

Model a library: books and their physical copies, members who borrow and return them, a holds queue, due dates and fines, and finally member tiers, search and an overdue report. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 068                # your code
npm run test:solution -- 068   # the reference solution
```

---

## L1 · Books, copies, borrow and return

```ts
const lib = new Library({ now: () => Date.now() });
lib.addBook({ isbn: 'g1', title: 'Godaan', author: 'Munshi Premchand' });
lib.addCopy('g1');                 // 'g1-1'
lib.addMember('asha');             // tier 'basic'
lib.borrow('asha', 'g1');          // { copyId: 'g1-1', isbn: 'g1', memberId: 'asha', borrowedAt, dueAt }
lib.returnCopy('g1-1');            // { fine: 0 }
```

- A **book** is the title (`isbn`, `title`, `author`). A **copy** is a physical item. Copy ids are `<isbn>-<n>`, with `n` counting from 1 per book.
- `addBook` throws an `Error` containing `already exists` for a duplicate isbn. `addMember(id, tier = 'basic')` does the same for a duplicate id.
- `borrow(memberId, isbn)` lends the **lowest-numbered available** copy and returns a `Loan`. `dueAt = borrowedAt + loanDays × DAY` (`loanDays` defaults to 14; `DAY` is exported). Check in this order:
  1. unknown member → `Error` containing `unknown member`
  2. unknown book → `Error` containing `unknown book`
  3. the member already has a copy of this book → `Error` containing `already borrowed`
  4. (L3) the member is at their limit → `LimitError`
  5. no copy available → `NotAvailableError`
- `returnCopy(copyId)` returns `{ fine }`. An unknown copy throws `unknown copy`. A copy that isn't on loan throws `not on loan`.
- `available(isbn)` counts copies free to borrow. `loansOf(memberId)` lists the member's current loans.

## L2 · Holds, due dates and fines

- `placeHold(memberId, isbn)` adds the member to the book's FIFO holds queue and returns their 1-based position. It throws an `Error` containing `available` if a copy is free right now, `already borrowed` if the member has a copy, and `hold exists` if they're already in the queue.
- When a copy is **returned** or **added** and the queue isn't empty, the copy becomes **reserved** for the first member in the queue (who leaves the queue). A reserved copy doesn't count in `available()`, and only that member can borrow it. `returnCopy` then also returns `reservedFor: memberId`.
- `holdsFor(isbn)` returns the queue.
- Fines: returning after `dueAt` costs `finePerDay` (default 10) for **each started day** late: `ceil((returnedAt - dueAt) / DAY) × finePerDay`. Returning exactly at `dueAt` is free. Fines add up per member: `finesOwed(memberId)`. `payFine(memberId, amount)` returns what's left; an amount `<= 0` or more than owed throws a `RangeError`.

## L3 · Tiers, search and the overdue report

- Members have a tier. `limits` (default `{ basic: 2, premium: 5 }`) is the maximum number of loans at once. Borrowing beyond it throws `LimitError`.
- `search({ title?, author? })` returns books where each given field contains the text, **case-insensitive**. Results are sorted by title, then isbn. An empty query returns every book.
- `overdueReport()` lists every loan where `now > dueAt` as `{ memberId, copyId, title, daysOverdue }`, with `daysOverdue = ceil((now - dueAt) / DAY)`. Sort by `daysOverdue` descending, then `copyId` ascending.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
