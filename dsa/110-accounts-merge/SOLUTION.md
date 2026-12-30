# 110 · Accounts Merge: Solution and analysis

## Why interviewers ask this

- **It's union-find on real data.** The nodes are email strings, not neat integers, so you have to map them to ids. The groups are joined transitively through chains of shared emails. Both are what union-find looks like outside textbooks.
- **It's a real production problem.** This is **entity resolution** (also called identity resolution or record linkage): deciding which records refer to the same person. CRMs (customer relationship management systems) deduplicating customers, banks linking accounts for fraud and KYC checks, ad platforms stitching a user's devices together, and marketplaces detecting one seller running many shops all do versions of it.
- **The output rules test care.** Sorting, de-duplicating, the name rule, and the output order are small details that separate "works on the example" from "passes every test".

**At SDE-2 level, they expect you to:** choose union-find (or DFS over an email graph) quickly, write it with string-to-id mapping in about 20 minutes, get every output detail right, and discuss how this scales and what goes wrong with real data (shared family emails, typos).

## The key idea

Treat each **email** as a node. An account says "all of these emails belong together", so union each of its emails with its first email. Afterwards, emails with the same root belong to the same person.

```
 accounts                         unions
 John: js, jny                    js ── jny
 John: js, j00                    js ── j00
 Mary: m                          (alone)
 John: jb                         (alone)

 groups by root:   {js, jny, j00}   {m}   {jb}
```

Why union emails and not accounts? An account is just a list of emails. Linking through emails handles the transitive case automatically: if account 1 and account 3 never share an email but both share one with account 2, they end up in the same set because their emails are joined through account 2's emails.

## How to recognise this pattern

- "If X and Y share any Z, they're the same group", with chains of sharing.
- Deduplicate, merge, cluster, or group records by overlapping attributes.
- Nodes identified by strings or other keys: map them to integer ids with a hash map.

Related problems: Number of Connected Components (101), Similar String Groups, Sentence Similarity II, Most Stones Removed with Same Row or Column, Synonymous Sentences.

## Approaches

**1. Brute force: repeated pairwise merging.** Keep merging any two groups that share an email until nothing changes. O(A² · k) per pass, up to A passes. The tests use this as the reference for small inputs.

**2. Better: build a graph and DFS.** Make an adjacency list where each email links to the account's first email, then run DFS (with an explicit stack) from each unvisited email to collect a component. O(E) plus sorting. Perfectly good for one batch.

**3. Optimal and incremental: union-find.** O(E · α(E)) for the unions plus O(E log E) to sort the output. Same complexity as DFS for one batch, but it also supports the streaming L3 version directly.

**How to talk through it in an interview:** "Accounts that share an email are the same person, transitively, which makes this connected components on a graph of emails. I'll map each email to an id, union the emails within each account, then group by root, sort, and attach the name. DFS works just as well for a batch; union-find also handles accounts arriving one at a time."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Merge and format | Union-find over email ids; group by root; sort emails; sort groups by first email; earliest account's name. |
| L2 | 50,000 accounts, 100,000-long chain | Iterative `find` with path compression; union by size; no rebuilding. |
| L3 | Streaming adds and lookups | Each root keeps its member list, merged small-into-large. Name and arrival order live on the root. |

### Why keep member lists on the root (L3)?

`accountOf(email)` needs all of a person's emails. Without member lists, you'd scan every email to find the ones with the same root: O(E) per lookup. With a list per root, the lookup is O(k log k) to sort the k emails it returns. When two groups merge, the smaller list is appended to the larger one. Each email can only move to a list at least twice as big as its old one, so it moves at most log₂ E times. Total merging cost: O(E log E).

### How does the name rule survive merges?

Each root stores the arrival index of its group's earliest account and that account's name. When two groups merge, the surviving root takes whichever of the two arrival indexes is smaller, along with its name. The batch `accountsMerge` simply adds accounts in input order, so it follows the same rule.

## Solution

See [`solution/index.ts`](./solution/index.ts). The batch function reuses the streaming class:

```ts
export function accountsMerge(accounts: string[][]): string[][] {
  const index = new AccountIndex();
  for (const acc of accounts) {
    if (acc.length < 2) throw new RangeError('each account must be [name, email, ...]');
    index.add(acc[0]!, acc.slice(1));
  }
  return index.snapshot();
}
```

The interesting part of `AccountIndex`:

```ts
add(name: string, emails: string[]): void {
  if (emails.length === 0) throw new RangeError('an account needs at least one email');
  const order = this.added++;
  let first = -1;
  for (const e of emails) {
    let x = this.id.get(e);
    if (x === undefined) {                       // a new email becomes its own group
      x = this.parent.length;
      this.id.set(e, x); this.parent.push(x); this.members.push([e]);
      this.name.push(name); this.order.push(order); this.groups++;
    }
    if (first === -1) first = x; else this.union(first, x);
  }
}

private union(a: number, b: number): void {
  let ra = this.find(a), rb = this.find(b);
  if (ra === rb) return;
  if (this.members[ra]!.length < this.members[rb]!.length) [ra, rb] = [rb, ra];
  this.parent[rb] = ra;
  for (const e of this.members[rb]!) this.members[ra]!.push(e);   // small into large
  this.members[rb] = [];
  if (this.order[rb]! < this.order[ra]!) { this.order[ra] = this.order[rb]!; this.name[ra] = this.name[rb]!; }
  this.groups--;
}
```

## Complexity

E = total emails across all accounts, U = distinct emails, k = emails in one person's group.

| Operation | Time | Space |
| --- | --- | --- |
| `accountsMerge` | O(E · α(U) + U log U) | O(U) |
| `add` (k emails) | O(k · α(U)) amortised, plus small-into-large moves (O(U log U) over all adds) | O(k) new |
| `accountOf` | O(α(U) + k log k) (sorting the result) | O(k) |
| `snapshot` | O(U log U) | O(U) |

## Common mistakes

1. **Merging by name.** Two Johns are not the same person unless they share an email.
2. **Merging only directly overlapping accounts.** Misses transitive chains (a-b, c-d, then b-c).
3. **Keeping duplicate emails** in the output, or forgetting to sort them.
4. **Recursive `find` or recursive DFS** on a 100,000-account chain.
5. **Unioning every pair of emails within an account.** O(k²) per account. Union each with the first one instead.
6. **Leaving the output in an arbitrary order** (for example, map iteration order). The tests expect sorting by first email.
7. **In L3, scanning all emails for each lookup**, or rebuilding the whole grouping after every `add`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | The core behaviour, with the output rules. |
| chain a-b, c-d, b-c | Transitive merging (mistake 2). |
| duplicate emails, same name but different people | Mistakes 1 and 3. |
| no accounts, one account | Edge cases; emails get sorted even with no merging. |
| `RangeError` for an account with no email | Validation. |
| 300 random inputs vs repeated pairwise merge | Correctness, including the name rule. |
| 50,000 random accounts | Speed, and every email appears exactly once in the output. |
| 100,000-account chain | Deep merging without recursion (mistake 4). |
| 50,000 accounts on one hub email | One giant group. |
| 20 medium inputs vs brute force | Medium-size cross-check. |
| L3 merge on arrival, lookups, unknown email, duplicates | The streaming API. |
| L3 earliest name wins | The name rule across later merges. |
| L3 snapshot after every add vs a fresh batch merge | The stream always matches the batch answer. |
| L3 100,000 adds with lookups | Speed (mistake 7). |

## How to test

```bash
cd practice/dsa
npm test -- 110
npx vitest 110                  # watch mode
npx vitest run 110 -t "L2"      # one level
npm run test:solution -- 110
```

## Follow-up questions to expect

- **"Emails differ only in case or dots (John.Smith@gmail.com vs johnsmith@gmail.com)."** Normalise before using an email as a key: lowercase it, and apply provider rules carefully (Gmail ignores dots and anything after `+` in the local part; most providers don't). Keep the original for display.
- **"A shared family or office email merges strangers."** Real entity resolution doesn't trust every link equally. Mark known shared addresses, require two matching signals (email plus phone, say), or cap the size of a group and flag large ones for review. Union-find can't undo a merge, so be conservative about what you union.
- **"Records also have phone numbers and device ids."** Add them as more node types in the same union-find. Every key that identifies a person becomes a node, and each record unions its keys.
- **"Billions of records across many machines."** Run connected components as a distributed job (label propagation in Spark, or a union-find per partition followed by merging the boundary links). Production identity graphs are built and updated this way, often in batches with an incremental layer for new sign-ups.
- **"A user deletes an email, so a group should split."** Union-find doesn't support splitting. Rebuild the affected group from its remaining accounts (find them via an email-to-accounts index), or rebuild everything periodically and treat splits as rare.
