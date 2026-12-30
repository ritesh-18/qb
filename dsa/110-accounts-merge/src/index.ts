// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** L1 + L2: each account is [name, ...emails]. Returns merged accounts as [name, ...sorted emails]. */
export function accountsMerge(accounts: string[][]): string[][] {
  throw new Error('TODO');
}

// L3: accounts arrive one at a time.
export class AccountIndex {
  constructor() {
    throw new Error('TODO');
  }

  add(name: string, emails: string[]): void {
    throw new Error('TODO');
  }

  accountOf(email: string): string[] | undefined {
    throw new Error('TODO');
  }

  get count(): number {
    throw new Error('TODO');
  }

  snapshot(): string[][] {
    throw new Error('TODO');
  }
}
