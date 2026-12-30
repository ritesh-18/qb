const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Union-find over emails (each new email gets an integer id). Each root keeps:
 *   - the list of its emails (merged small-into-large, so each email moves O(log n) times),
 *   - the name and arrival order of the earliest account in the group.
 */
export class AccountIndex {
  private readonly id = new Map<string, number>();
  private readonly emails: string[] = []; // id -> email
  private readonly parent: number[] = [];
  private readonly members: string[][] = []; // valid at roots only
  private readonly name: string[] = []; // valid at roots only
  private readonly order: number[] = []; // valid at roots only: when the group's first account arrived
  private groups = 0;
  private added = 0;

  private find(x: number): number {
    let r = x;
    while (this.parent[r]! !== r) r = this.parent[r]!;
    while (this.parent[x]! !== r) {
      const next = this.parent[x]!;
      this.parent[x] = r;
      x = next;
    }
    return r;
  }

  private union(a: number, b: number): void {
    let ra = this.find(a), rb = this.find(b);
    if (ra === rb) return;
    if (this.members[ra]!.length < this.members[rb]!.length) [ra, rb] = [rb, ra];
    this.parent[rb] = ra;
    for (const e of this.members[rb]!) this.members[ra]!.push(e);
    this.members[rb] = [];
    if (this.order[rb]! < this.order[ra]!) { // keep the earliest account's name
      this.order[ra] = this.order[rb]!;
      this.name[ra] = this.name[rb]!;
    }
    this.groups--;
  }

  add(name: string, emails: string[]): void {
    if (emails.length === 0) throw new RangeError('an account needs at least one email');
    const order = this.added++;
    let first = -1;
    for (const e of emails) {
      let x = this.id.get(e);
      if (x === undefined) {
        x = this.parent.length;
        this.id.set(e, x);
        this.emails.push(e);
        this.parent.push(x);
        this.members.push([e]);
        this.name.push(name);
        this.order.push(order);
        this.groups++;
      }
      if (first === -1) first = x;
      else this.union(first, x);
    }
  }

  accountOf(email: string): string[] | undefined {
    const x = this.id.get(email);
    if (x === undefined) return undefined;
    const r = this.find(x);
    return [this.name[r]!, ...[...this.members[r]!].sort(byString)];
  }

  get count(): number {
    return this.groups;
  }

  snapshot(): string[][] {
    const out: string[][] = [];
    for (let x = 0; x < this.parent.length; x++) {
      if (this.parent[x] === x) out.push([this.name[x]!, ...[...this.members[x]!].sort(byString)]);
    }
    return out.sort((a, b) => byString(a[1]!, b[1]!)); // emails are unique, so this order is total
  }
}

export function accountsMerge(accounts: string[][]): string[][] {
  const index = new AccountIndex();
  for (const acc of accounts) {
    if (acc.length < 2) throw new RangeError('each account must be [name, email, ...]');
    index.add(acc[0]!, acc.slice(1));
  }
  return index.snapshot();
}
