import { describe, it, expect } from 'vitest';
import { accountsMerge, AccountIndex } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute force: keep merging any two groups that share an email until nothing changes.
function bruteMerge(accounts: string[][]): string[][] {
  let groups = accounts.map((a) => ({ name: a[0]!, first: accounts.indexOf(a), emails: new Set(a.slice(1)) }));
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        if ([...groups[j]!.emails].some((e) => groups[i]!.emails.has(e))) {
          for (const e of groups[j]!.emails) groups[i]!.emails.add(e);
          if (groups[j]!.first < groups[i]!.first) { groups[i]!.first = groups[j]!.first; groups[i]!.name = groups[j]!.name; }
          groups = groups.filter((_, k) => k !== j);
          merged = true;
          break outer;
        }
      }
    }
  }
  return groups
    .map((g) => [g.name, ...[...g.emails].sort()])
    .sort((a, b) => (a[1]! < b[1]! ? -1 : 1));
}

function randomAccounts(rand: () => number, count: number, emailPool: number, maxEmails: number): string[][] {
  return Array.from({ length: count }, () => {
    // Names are random; a merged group takes the name of its earliest account (see the README).
    const k = 1 + Math.floor(rand() * maxEmails);
    const emails = Array.from({ length: k }, () => `u${Math.floor(rand() * emailPool)}@mail.com`);
    return [`Name${Math.floor(rand() * 5)}`, ...emails];
  });
}

describe('L1 · merge accounts that share an email', () => {
  it('solves the classic example', () => {
    const accounts = [
      ['John', 'johnsmith@mail.com', 'john_newyork@mail.com'],
      ['John', 'johnsmith@mail.com', 'john00@mail.com'],
      ['Mary', 'mary@mail.com'],
      ['John', 'johnnybravo@mail.com'],
    ];
    expect(accountsMerge(accounts)).toEqual([
      ['John', 'john00@mail.com', 'john_newyork@mail.com', 'johnsmith@mail.com'],
      ['John', 'johnnybravo@mail.com'],
      ['Mary', 'mary@mail.com'],
    ]);
  });

  it('merges through a chain of shared emails (a-b, b-c, c-d)', () => {
    expect(accountsMerge([['P', 'a', 'b'], ['P', 'x'], ['P', 'c', 'd'], ['P', 'b', 'c']])).toEqual([
      ['P', 'a', 'b', 'c', 'd'],
      ['P', 'x'],
    ]);
  });

  it('removes duplicate emails, and keeps people with the same name apart', () => {
    expect(accountsMerge([['Ann', 'z@x', 'z@x', 'a@x'], ['Ann', 'q@x']])).toEqual([
      ['Ann', 'a@x', 'z@x'],
      ['Ann', 'q@x'],
    ]);
  });

  it('handles no accounts and a single account', () => {
    expect(accountsMerge([])).toEqual([]);
    expect(accountsMerge([['Solo', 'b@x', 'a@x']])).toEqual([['Solo', 'a@x', 'b@x']]);
  });

  it('throws RangeError for an account with no email', () => {
    expect(() => accountsMerge([['NoEmail']])).toThrow(RangeError);
    expect(() => accountsMerge([[]])).toThrow(RangeError);
  });

  it('matches a repeated-pairwise-merge brute force on 300 random inputs', () => {
    const rand = mulberry32(110);
    for (let t = 0; t < 300; t++) {
      const accounts = randomAccounts(rand, Math.floor(rand() * 12), 15, 3);
      expect(accountsMerge(accounts)).toEqual(bruteMerge(accounts));
    }
  });
});

describe('L2 · near-linear time', () => {
  it('50,000 accounts with emails from a pool of 200,000 finish quickly (comparing account pairs would not)', () => {
    const rand = mulberry32(5);
    const accounts = randomAccounts(rand, 50_000, 200_000, 5);
    const start = performance.now();
    const merged = accountsMerge(accounts);
    expect(performance.now() - start).toBeLessThan(1500);
    const distinct = new Set(accounts.flatMap((a) => a.slice(1))).size;
    expect(merged.reduce((s, a) => s + a.length - 1, 0)).toBe(distinct); // every email exactly once
    expect(merged.length).toBe(10_779);
  });

  it('one long chain of 100,000 accounts collapses into a single account', () => {
    const accounts: string[][] = [];
    for (let i = 0; i < 100_000; i++) accounts.push(['Chain', `e${i}`, `e${i + 1}`]);
    const merged = accountsMerge(accounts);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toHaveLength(100_002);
  });

  it('50,000 accounts sharing one hub email merge into one', () => {
    const accounts: string[][] = [];
    for (let i = 0; i < 50_000; i++) accounts.push(['Hub', 'hub@x', `own${i}@x`]);
    expect(accountsMerge(accounts)[0]).toHaveLength(50_002);
  });

  it('matches brute force on 20 medium inputs', () => {
    const rand = mulberry32(20);
    for (let t = 0; t < 20; t++) {
      const accounts = randomAccounts(rand, 60, 120, 3);
      expect(accountsMerge(accounts)).toEqual(bruteMerge(accounts));
    }
  });
});

describe('L3 · streaming account index', () => {
  it('merges as accounts arrive and answers lookups', () => {
    const idx = new AccountIndex();
    idx.add('John', ['a@x', 'b@x']);
    idx.add('John', ['c@x']);
    expect(idx.count).toBe(2);
    expect(idx.accountOf('c@x')).toEqual(['John', 'c@x']);
    idx.add('John', ['b@x', 'c@x']); // joins the two groups
    expect(idx.count).toBe(1);
    expect(idx.accountOf('a@x')).toEqual(['John', 'a@x', 'b@x', 'c@x']);
  });

  it('returns undefined for an unknown email and counts duplicates once', () => {
    const idx = new AccountIndex();
    idx.add('Ann', ['a@x', 'a@x']);
    idx.add('Ann', ['a@x']);
    expect(idx.accountOf('nobody@x')).toBeUndefined();
    expect(idx.count).toBe(1);
    expect(idx.accountOf('a@x')).toEqual(['Ann', 'a@x']);
  });

  it('keeps the name of the earliest account in a group', () => {
    const idx = new AccountIndex();
    idx.add('First', ['x@x']);
    idx.add('Second', ['y@x', 'z@x']);
    idx.add('Third', ['z@x', 'x@x']);
    expect(idx.accountOf('y@x')).toEqual(['First', 'x@x', 'y@x', 'z@x']);
  });

  it('throws RangeError when adding an account with no emails', () => {
    const idx = new AccountIndex();
    expect(() => idx.add('Empty', [])).toThrow(RangeError);
  });

  it('snapshot after every add matches a fresh batch merge', () => {
    const rand = mulberry32(1100);
    for (let t = 0; t < 30; t++) {
      const accounts = randomAccounts(rand, 1 + Math.floor(rand() * 10), 12, 3);
      const idx = new AccountIndex();
      accounts.forEach((acc, i) => {
        idx.add(acc[0]!, acc.slice(1));
        const expected = bruteMerge(accounts.slice(0, i + 1));
        expect(idx.snapshot()).toEqual(expected);
        expect(idx.count).toBe(expected.length);
      });
    }
  });

  it('100,000 streamed adds with lookups stay fast', () => {
    const rand = mulberry32(11);
    const idx = new AccountIndex();
    const start = performance.now();
    for (let i = 0; i < 100_000; i++) {
      idx.add('P', [`m${Math.floor(rand() * 300_000)}`, `m${Math.floor(rand() * 300_000)}`]);
      if (i % 1000 === 0) idx.accountOf(`m${i}`);
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(idx.count).toBeGreaterThan(0);
  });
});
