# 068 · Library Management (LLD): Solution and analysis

## Why interviewers ask this

- **It's a domain-modelling test.** The first thing to get right is that a *book* (a title with an ISBN) and a *copy* (a physical item on a shelf) are different things. Candidates who model only "books with a count" get stuck the moment the interviewer asks "which copy did Asha take?" or "copy 3 is damaged".
- **It has rules that interact.** Holds, due dates, fines and tier limits each look simple. The interesting part is the interactions: a returned copy must go to the person waiting, not to whoever asks next; a member at their limit can't jump the queue.
- **It's close to real business systems.** The same shapes appear in equipment rental, hotel inventory (question 076) and stock reservations (question 077): an item type, individual units, reservations, time-based charges.

**At SDE-2 level, they expect you to:** identify the entities (Book, Copy, Member, Loan, Hold) quickly, keep each rule in one place, use an injected clock for due dates, and explain the order in which you check errors. Clean, readable code matters more than clever code here.

## The key idea

Model each **copy** as a small state machine, and let the holds queue decide who gets a copy when it comes back:

```
                borrow                     return (queue empty)
 ┌───────────┐ ───────► ┌────────┐ ─────────────────────────► ┌───────────┐
 │ available │          │ loaned │                            │ available │
 └───────────┘          └────────┘ ─────────┐                 └───────────┘
       ▲                                     │ return (queue: ravi, meera)
       │                                     ▼
       │                         ┌──────────────────────┐
       └──── borrow by ravi ──── │ reserved for 'ravi'  │   queue: meera
             (becomes loaned)    └──────────────────────┘
```

**Entities:**

```
Book   { isbn, title, author }               one per title
Copy   { id, isbn, status, reservedFor, loan }   one per physical item
Member { id, tier, fines }
Loan   { copyId, isbn, memberId, borrowedAt, dueAt }   lives on the copy while it's out
holds: Map<isbn, memberId[]>                 FIFO per title
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Books, copies, borrow, return | Separate Book and Copy. Copy ids are derived (`g1-2`), so they're readable in tests and logs. Errors are checked in a fixed, documented order. |
| L2 | Holds, due dates, fines | One FIFO queue per title. A returned or new copy goes through `assignToNextHold`, the single place where reservations happen. Fines use the injected clock and round up per started day. |
| L3 | Tiers, search, overdue report | Limits come from a table, not `if (tier === 'premium')`. Search and the report are read-only queries over the same state. |

### Why reserve the copy instead of notifying and hoping?

If a returned copy just became "available", anyone could borrow it before Ravi, who has been waiting, gets there. Reserving it for the head of the queue makes the queue meaningful. Real libraries also give the holder a few days to collect it. That's a natural follow-up: a hold expiry that passes the copy to the next person.

### Why is the order of checks part of the spec?

If a member is unknown *and* the book is unavailable, which error do they get? Leaving it to chance makes behaviour depend on implementation details and makes tests flaky across implementations. The rule used here is: identity first (member, book), then the member's own state (already borrowed, limit), then the inventory.

### Why round fines up per started day?

That's how most libraries and rental businesses charge, and it avoids fractional fines. The test returns a book 2 days and 1 millisecond late and expects 3 days of fines, so floor division (mistake 4) is caught.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
borrow(memberId: string, isbn: string): Loan {
  const member = this.member(memberId);               // unknown member
  const list = this.copiesOf(isbn);                   // unknown book
  if (list.some((c) => c.loan?.memberId === memberId)) throw new Error(`${memberId} already borrowed ${isbn}`);
  const limit = this.limits[member.tier];
  if (this.loansOf(memberId).length >= limit) throw new LimitError(`...`);
  const copy =
    list.find((c) => c.status === 'reserved' && c.reservedFor === memberId) ??
    list.find((c) => c.status === 'available');
  if (!copy) throw new NotAvailableError(`no copy of ${isbn} available`);
  // create the loan with dueAt = now + loanDays * DAY
}

returnCopy(copyId: string): ReturnResult {
  // ...validate...
  const late = this.now() - copy.loan.dueAt;
  const fine = late > 0 ? Math.ceil(late / DAY) * this.finePerDay : 0;
  copy.loan = null;
  copy.status = 'available';
  this.assignToNextHold(copy);   // may turn it into 'reserved'
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `addBook`, `addMember` | O(1) | |
| `addCopy`, `returnCopy` | O(1) amortised | `shift()` on the queue is O(q); fine for short queues. |
| `borrow`, `available` | O(c) | c = copies of that title. |
| `loansOf` | O(all copies) | Index loans by member for large libraries. |
| `search` | O(B log B) | B = books. A real system uses a search index. |
| `overdueReport` | O(C log C) | C = copies. |

## Common mistakes

1. **One record per title with a `count`.** You can't tell which copy is out, who has it, or which one is damaged.
2. **Making a returned copy "available" while people are waiting.** The queue becomes decoration.
3. **Forgetting new copies when there's a queue.** The test `a new copy also goes to the holds queue first` covers it.
4. **Floor instead of ceil for late days**, so a day and a half late costs one day.
5. **`Date.now()` inside the class.** Testing a 14-day loan then needs real waiting or global mocks.
6. **`if (tier === 'premium') limit = 5`** spread across methods. Keep limits in one table so a new tier is a data change.
7. **Allowing a hold when a copy is on the shelf**, or allowing someone to hold a book they already have.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| numbers copies, borrows the lowest free copy | Book vs copy (mistake 1) and the Loan shape. |
| NotAvailableError / return and re-borrow | The basic lifecycle. |
| unknown books, members, copies | Clear error messages for each case. |
| can't borrow two copies of the same book | A realistic library rule. |
| holds FIFO, only when nothing is free | Queue rules (mistake 7). |
| returned copy reserved for the first in queue | Mistake 2. |
| new copy goes to the queue | Mistake 3. |
| fines per started day | Boundary at exactly `dueAt`, and the ceil rule (mistake 4). |
| custom loan length and fine rate | Configuration, not hard-coded numbers. |
| tier limits | Table-driven limits (mistake 6). |
| search | Case-insensitive, combined filters, sorted. |
| overdue report | Sorting by days, then copy id. |

## How to test

```bash
cd practice/sde
npm test -- 068
npx vitest 068                  # watch mode
npx vitest run 068 -t "L2"      # one level
npm run test:solution -- 068
```

## Follow-up questions to expect

- **"Ravi never collects his reserved copy."** Add a hold expiry: when a copy is reserved, record `reservedUntil = now + 3 days`. A periodic job (or a check on every borrow and return) expires stale reservations and passes the copy to the next person in the queue. Notify members when a copy is reserved and when their hold expires.
- **"Store this in a database. What are the tables?"** `books`, `copies(book_id, status, reserved_for)`, `members`, `loans(copy_id, member_id, borrowed_at, due_at, returned_at)`, `holds(book_id, member_id, created_at)`. Keep closed loans (with `returned_at`) for history instead of deleting them. Add a unique index on open loans per copy so two people can't borrow the same copy.
- **"Two librarians lend the last copy at the same time."** Make the status change conditional: `UPDATE copies SET status = 'loaned' WHERE id = $1 AND status = 'available'` and check the affected row count. The same idea as seat locks in question 069.
- **"Search is slow with a million books."** Use a full-text search engine (Elasticsearch, OpenSearch, or Postgres `tsvector`) with an index on title and author, plus typo tolerance. Keep it in sync from change events (question 044's outbox pattern).
- **"Members with unpaid fines shouldn't borrow."** Add a check in `borrow` after the identity checks: if `fines > threshold`, throw a `FinesOwedError`. Because the checks live in one method in a documented order, this is a one-line change.
