import { describe, it, expect, vi } from 'vitest';
import {
  applyEvent,
  rehydrate,
  EventStore,
  AccountService,
  BalanceProjection,
  ConcurrencyError,
  InsufficientFundsError,
  type AccountEvent,
} from '../src/index';

const opened: AccountEvent = { type: 'AccountOpened', accountId: 'acc-1', owner: 'Meera' };

describe('L1 · rebuild state from events', () => {
  it('opening creates an account with zero balance at version 1', () => {
    expect(applyEvent(undefined, opened)).toEqual({ id: 'acc-1', owner: 'Meera', balance: 0, status: 'open', version: 1 });
  });

  it('replays deposits and withdrawals into a balance', () => {
    const state = rehydrate([
      opened,
      { type: 'MoneyDeposited', amount: 10_000 },
      { type: 'MoneyWithdrawn', amount: 2_500 },
      { type: 'MoneyDeposited', amount: 500 },
    ]);
    expect(state).toMatchObject({ balance: 8_000, version: 4, status: 'open' });
  });

  it('does not mutate the previous state', () => {
    const s1 = applyEvent(undefined, opened);
    const s2 = applyEvent(s1, { type: 'MoneyDeposited', amount: 100 });
    expect(s1.balance).toBe(0);
    expect(s2.balance).toBe(100);
  });

  it('closing changes the status; no events means no account', () => {
    expect(rehydrate([opened, { type: 'AccountClosed' }])).toMatchObject({ status: 'closed', version: 2 });
    expect(rehydrate([])).toBeUndefined();
  });

  it('rejects impossible histories', () => {
    expect(() => applyEvent(undefined, { type: 'MoneyDeposited', amount: 1 })).toThrow(/opened/);
    expect(() => rehydrate([opened, opened])).toThrow(/already/);
  });
});

describe('L2 · commands, validation and optimistic concurrency', () => {
  it('commands append events and return the new version', () => {
    const store = new EventStore();
    const svc = new AccountService(store);
    expect(svc.open('a', 'Ravi')).toBe(1);
    expect(svc.deposit('a', 5_000)).toBe(2);
    expect(svc.withdraw('a', 1_200)).toBe(3);
    expect(svc.load('a')).toMatchObject({ balance: 3_800, version: 3 });
    expect(store.read('a').map((e) => [e.version, e.event.type])).toEqual([
      [1, 'AccountOpened'],
      [2, 'MoneyDeposited'],
      [3, 'MoneyWithdrawn'],
    ]);
  });

  it('validates commands and writes nothing when they fail', () => {
    const store = new EventStore();
    const svc = new AccountService(store);
    svc.open('a', 'Ravi');
    svc.deposit('a', 1_000);
    expect(() => svc.withdraw('a', 1_001)).toThrow(InsufficientFundsError);
    expect(() => svc.deposit('a', 0)).toThrow(RangeError);
    expect(() => svc.deposit('a', 10.5)).toThrow(RangeError);
    expect(() => svc.deposit('missing', 10)).toThrow(/not found/);
    expect(() => svc.open('a', 'Someone')).toThrow(/exists/);
    expect(() => svc.close('a')).toThrow(/balance/);
    expect(store.version('a')).toBe(2);
  });

  it('a closed account rejects further commands', () => {
    const svc = new AccountService(new EventStore());
    svc.open('a', 'Ravi');
    svc.close('a');
    expect(() => svc.deposit('a', 100)).toThrow(/closed/);
  });

  it('the store rejects an append at the wrong expected version', () => {
    const store = new EventStore();
    store.append('a', [opened], 0);
    store.append('a', [{ type: 'MoneyDeposited', amount: 1 }], 1);
    const err = (() => {
      try {
        store.append('a', [{ type: 'MoneyDeposited', amount: 1 }], 1);
      } catch (e) {
        return e;
      }
    })();
    expect(err).toBeInstanceOf(ConcurrencyError);
    expect(err).toMatchObject({ expected: 1, actual: 2 });
    expect(store.version('a')).toBe(2);
  });

  it('a command with a stale expectedVersion fails (lost update prevented)', () => {
    const svc = new AccountService(new EventStore());
    svc.open('a', 'Ravi');
    svc.deposit('a', 1_000);
    const seen = svc.load('a')!.version; // two tellers both read version 2
    svc.withdraw('a', 800, seen);
    expect(() => svc.withdraw('a', 800, seen)).toThrow(ConcurrencyError);
    expect(svc.load('a')!.balance).toBe(200);
  });

  it('stored events carry a global position across streams', () => {
    const store = new EventStore();
    const svc = new AccountService(store);
    svc.open('a', 'A');
    svc.open('b', 'B');
    svc.deposit('a', 10);
    expect(store.readAll().map((e) => [e.position, e.streamId, e.version])).toEqual([
      [1, 'a', 1],
      [2, 'b', 1],
      [3, 'a', 2],
    ]);
    expect(store.readAll(2).map((e) => e.position)).toEqual([3]);
  });
});

describe('L3 · snapshots and projections', () => {
  it('takes a snapshot every N events', () => {
    const svc = new AccountService(new EventStore(), { snapshotEvery: 3 });
    svc.open('a', 'Ravi');
    svc.deposit('a', 100);
    expect(svc.snapshot('a')).toBeUndefined();
    svc.deposit('a', 100);
    expect(svc.snapshot('a')).toEqual({ version: 3, state: expect.objectContaining({ balance: 200, version: 3 }) });
    svc.deposit('a', 100);
    svc.deposit('a', 100);
    svc.deposit('a', 100);
    expect(svc.snapshot('a')!.version).toBe(6);
  });

  it('loads from the snapshot and only reads newer events', () => {
    const store = new EventStore();
    const svc = new AccountService(store, { snapshotEvery: 5 });
    svc.open('a', 'Ravi');
    for (let i = 0; i < 6; i++) svc.deposit('a', 100); // version 7, snapshot at 5
    const read = vi.spyOn(store, 'read');
    expect(svc.load('a')).toMatchObject({ balance: 600, version: 7 });
    expect(read).toHaveBeenCalledWith('a', 5);
    expect(read.mock.results[0]!.value).toHaveLength(2);
  });

  it('a snapshot gives the same state as a full replay', () => {
    const store = new EventStore();
    const withSnap = new AccountService(store, { snapshotEvery: 2 });
    withSnap.open('a', 'Ravi');
    withSnap.deposit('a', 700);
    withSnap.withdraw('a', 300);
    withSnap.deposit('a', 50);
    withSnap.withdraw('a', 1);
    expect(withSnap.load('a')).toEqual(new AccountService(store).load('a'));
  });

  it('a projection builds a read model across all accounts', () => {
    const store = new EventStore();
    const svc = new AccountService(store);
    svc.open('b', 'B');
    svc.open('a', 'A');
    svc.deposit('a', 1_000);
    svc.deposit('b', 300);
    svc.withdraw('a', 100);
    svc.withdraw('b', 300);
    svc.close('b');
    const p = new BalanceProjection();
    expect(p.catchUp(store)).toBe(7);
    expect(p.balanceOf('a')).toBe(900);
    expect(p.balanceOf('b')).toBe(0);
    expect(p.totalBalance()).toBe(900);
    expect(p.openAccounts()).toEqual(['a']);
    expect(p.position).toBe(7);
  });

  it('catchUp only processes new events, and apply ignores replays', () => {
    const store = new EventStore();
    const svc = new AccountService(store);
    svc.open('a', 'A');
    const p = new BalanceProjection();
    p.catchUp(store);
    svc.deposit('a', 50);
    expect(p.catchUp(store)).toBe(1);
    for (const e of store.readAll()) p.apply(e); // duplicate delivery
    expect(p.balanceOf('a')).toBe(50);
  });

  it('rebuild starts from scratch and reaches the same result', () => {
    const store = new EventStore();
    const svc = new AccountService(store);
    svc.open('a', 'A');
    svc.deposit('a', 70);
    const p = new BalanceProjection();
    p.catchUp(store);
    p.apply({ streamId: 'a', version: 99, position: 3, event: { type: 'MoneyDeposited', amount: 1_000_000 } }); // a bad write
    expect(p.balanceOf('a')).toBe(1_000_070);
    p.rebuild(store);
    expect(p.balanceOf('a')).toBe(70);
    expect(p.position).toBe(2);
  });
});
