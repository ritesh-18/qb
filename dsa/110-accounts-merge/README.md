# 110 · Accounts Merge

**Topic:** union-find on strings, grouping · **Asked at:** Meta, Google, Amazon, LinkedIn, Uber

You have a list of user accounts, each with a name and some email addresses. Two accounts belong to the same person if they share **any** email. Merge them. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 110                 # your code
npm run test:solution -- 110    # the reference solution
```

---

## L1 · Merge the accounts

```ts
export function accountsMerge(accounts: string[][]): string[][];

accountsMerge([
  ['John', 'johnsmith@mail.com', 'john_newyork@mail.com'],
  ['John', 'johnsmith@mail.com', 'john00@mail.com'],
  ['Mary', 'mary@mail.com'],
  ['John', 'johnnybravo@mail.com'],
]);
// [
//   ['John', 'john00@mail.com', 'john_newyork@mail.com', 'johnsmith@mail.com'],
//   ['John', 'johnnybravo@mail.com'],
//   ['Mary', 'mary@mail.com'],
// ]
```

- Each account is `[name, email1, email2, ...]` with at least one email.
- Merging is **transitive**: if A shares an email with B, and B shares one with C, then A, B and C are one person, even if A and C share nothing.
- Two accounts with the same name but no shared email are **different** people.
- Output one entry per person: `[name, ...emails]`, with the emails **sorted** (normal string order) and without duplicates.
- **Name rule:** a merged account takes the name of its earliest account in the input.
- **Output order:** sort the merged accounts by their first (smallest) email.
- **Errors:** throw a `RangeError` for an account with no email (including `[]`).

## L2 · Near-linear time

- Handle **50,000 accounts** and a chain of **100,000 accounts** that all merge into one, quickly.
- Comparing every pair of accounts is O(A²), and "keep merging until nothing changes" is even worse.
- Give each email an integer id the first time you see it, and **union** all emails of an account with its first email. Then group emails by their root. That's O(E · α(E) + E log E), where E is the total number of emails (the log is for sorting the output).
- No recursion: the 100,000-account chain must work.

## L3 · A streaming index

Accounts now arrive one at a time, like sign-ups, and you must answer lookups between them.

```ts
export class AccountIndex {
  constructor();
  add(name: string, emails: string[]): void;          // RangeError if emails is empty
  accountOf(email: string): string[] | undefined;      // [name, ...sorted emails] of that person
  get count(): number;                                 // number of distinct people so far
  snapshot(): string[][];                              // same format and order as accountsMerge
}

const idx = new AccountIndex();
idx.add('John', ['a@x', 'b@x']);
idx.add('John', ['c@x']);
idx.count;              // 2
idx.add('John', ['b@x', 'c@x']);
idx.count;              // 1
idx.accountOf('a@x');   // ['John', 'a@x', 'b@x', 'c@x']
idx.accountOf('z@x');   // undefined
```

- The name rule is the same: a group keeps the name of the earliest account added to it.
- After any sequence of `add` calls, `snapshot()` must equal `accountsMerge` of the same accounts in the same order.
- Each `add` must be near O(k) for k emails, not a rebuild. 100,000 adds must run quickly.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
