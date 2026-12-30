import { describe, it, expect } from 'vitest';
import {
  ATM,
  Bank,
  planNotes,
  AuthError,
  InsufficientFundsError,
  CashUnavailableError,
  DailyLimitError,
  CardLockedError,
  type ATMOptions,
} from '../src/index';

const DAY = 86_400_000;

function fakeClock(start = Date.UTC(2026, 0, 5, 10)) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

function setup(options: ATMOptions = {}, balance = 50_000) {
  const bank = new Bank();
  bank.addAccount({ cardNumber: '4111', pin: '1234', balance });
  bank.addAccount({ cardNumber: '5222', pin: '0000', balance: 300 });
  const atm = new ATM(bank, options);
  return { bank, atm };
}

function login(atm: ATM, card = '4111', pin = '1234') {
  atm.insertCard(card);
  expect(atm.enterPin(pin)).toBe(true);
}

const sum = (notes: Record<number, number>) => Object.entries(notes).reduce((s, [d, n]) => s + Number(d) * n, 0);

describe('L1 · PIN, balance, withdraw', () => {
  it('logs in, shows the balance and withdraws', () => {
    const { bank, atm } = setup();
    login(atm);
    expect(atm.balance()).toBe(50_000);
    const notes = atm.withdraw(2_500);
    expect(sum(notes)).toBe(2_500);
    expect(atm.balance()).toBe(47_500);
    expect(bank.balanceOf('4111')).toBe(47_500);
  });

  it('a wrong PIN returns false and does not log in', () => {
    const { atm } = setup();
    atm.insertCard('4111');
    expect(atm.enterPin('9999')).toBe(false);
    expect(() => atm.balance()).toThrow(AuthError);
    expect(atm.enterPin('1234')).toBe(true);
    expect(atm.balance()).toBe(50_000);
  });

  it('everything needs a card and a PIN, and ejecting ends the session', () => {
    const { atm } = setup();
    expect(() => atm.enterPin('1234')).toThrow(AuthError);
    expect(() => atm.withdraw(100)).toThrow(AuthError);
    login(atm);
    expect(() => atm.insertCard('5222')).toThrow(/already/);
    atm.ejectCard();
    expect(() => atm.balance()).toThrow(AuthError);
    expect(() => atm.insertCard('9999')).toThrow(/unknown card/);
  });

  it('refuses bad amounts and overdrafts without changing the balance', () => {
    const { atm } = setup();
    login(atm, '5222', '0000');
    expect(() => atm.withdraw(150)).toThrow(RangeError);
    expect(() => atm.withdraw(0)).toThrow(RangeError);
    expect(() => atm.withdraw(-100)).toThrow(RangeError);
    expect(() => atm.withdraw(400)).toThrow(InsufficientFundsError);
    expect(atm.balance()).toBe(300);
    expect(sum(atm.withdraw(300))).toBe(300); // exactly the balance is fine
    expect(atm.balance()).toBe(0);
  });
});

describe('L2 · dispensing notes', () => {
  it('uses the fewest notes when there is plenty of cash', () => {
    const { atm } = setup();
    login(atm);
    expect(atm.withdraw(4_800)).toEqual({ 2000: 2, 500: 1, 200: 1, 100: 1 });
    expect(atm.cashLeft()).toEqual({ 2000: 98, 500: 99, 200: 99, 100: 99 });
  });

  it('finds an answer where greedy fails', () => {
    // Greedy takes the 500 and is stuck with 100 left and no 100s. Three 200s work.
    expect(planNotes(600, { 500: 1, 200: 3 })).toEqual({ 200: 3 });
    // Greedy takes 2000 then 500 and is stuck with 100 left. 2000 + 200×3 works (4 notes, fewer than 500×4 + 200×3).
    expect(planNotes(2_600, { 2000: 1, 500: 4, 200: 3 })).toEqual({ 2000: 1, 200: 3 });
    expect(planNotes(1_000, { 2000: 5, 500: 1 })).toBeNull();
  });

  it('refuses when the ATM cannot make the amount, and changes nothing', () => {
    const { atm, bank } = setup({ cash: { 2000: 1, 500: 1 } });
    login(atm);
    expect(() => atm.withdraw(1_000)).toThrow(CashUnavailableError);
    expect(() => atm.withdraw(3_000)).toThrow(CashUnavailableError); // more than the ATM holds
    expect(bank.balanceOf('4111')).toBe(50_000);
    expect(atm.cashLeft()).toEqual({ 2000: 1, 500: 1 });
    expect(atm.withdraw(2_500)).toEqual({ 2000: 1, 500: 1 });
    expect(atm.totalCash()).toBe(0);
  });

  it('keeps track of cash across customers', () => {
    const { atm } = setup({ cash: { 500: 3, 100: 5 } });
    expect(atm.totalCash()).toBe(2_000);
    login(atm);
    atm.withdraw(1_000);
    atm.ejectCard();
    login(atm, '5222', '0000');
    expect(atm.withdraw(300)).toEqual({ 100: 3 });
    expect(atm.cashLeft()).toEqual({ 500: 1, 100: 2 });
  });
});

describe('L3 · daily limit, card lock and the transaction log', () => {
  it('enforces a daily limit that resets at UTC midnight', () => {
    const clock = fakeClock();
    const { atm } = setup({ now: clock.now });
    login(atm);
    atm.withdraw(15_000);
    expect(() => atm.withdraw(5_100)).toThrow(DailyLimitError);
    atm.withdraw(5_000); // exactly reaches 20,000
    expect(() => atm.withdraw(100)).toThrow(DailyLimitError);
    clock.advance(DAY);
    expect(sum(atm.withdraw(2_000))).toBe(2_000);
  });

  it('uses each account’s own limit, and a failed withdrawal does not count towards it', () => {
    const clock = fakeClock();
    const bank = new Bank();
    bank.addAccount({ cardNumber: '1', pin: '1', balance: 100_000, dailyLimit: 5_000 });
    const atm = new ATM(bank, { now: clock.now, cash: { 2000: 1, 500: 10 } });
    login(atm, '1', '1');
    expect(() => atm.withdraw(6_000)).toThrow(DailyLimitError);
    expect(() => atm.withdraw(4_100)).toThrow(CashUnavailableError);
    expect(sum(atm.withdraw(5_000))).toBe(5_000);
  });

  it('locks the card after 3 wrong PINs in a row, across sessions', () => {
    const { atm } = setup();
    atm.insertCard('4111');
    expect(atm.enterPin('0001')).toBe(false);
    expect(atm.enterPin('0002')).toBe(false);
    atm.ejectCard();
    atm.insertCard('4111');
    expect(() => atm.enterPin('0003')).toThrow(CardLockedError);
    expect(() => atm.balance()).toThrow(AuthError); // card was ejected
    expect(() => atm.insertCard('4111')).toThrow(CardLockedError);
  });

  it('a correct PIN resets the wrong-PIN counter', () => {
    const { atm } = setup();
    atm.insertCard('4111');
    atm.enterPin('0001');
    atm.enterPin('0002');
    expect(atm.enterPin('1234')).toBe(true);
    atm.ejectCard();
    atm.insertCard('4111');
    expect(atm.enterPin('0003')).toBe(false);
    expect(atm.enterPin('0004')).toBe(false);
    expect(atm.enterPin('1234')).toBe(true);
  });

  it('logs every action with a timestamp and reason', () => {
    const clock = fakeClock(1_000);
    const { atm } = setup({ now: clock.now, cash: { 500: 1 } }, 1_000);
    atm.insertCard('4111');
    atm.enterPin('0000');
    atm.enterPin('1234');
    clock.advance(5);
    atm.balance();
    atm.withdraw(500);
    expect(() => atm.withdraw(500)).toThrow(CashUnavailableError);
    expect(() => atm.withdraw(800)).toThrow(InsufficientFundsError);
    expect(atm.transactions('4111')).toEqual([
      { type: 'pin_failed', at: 1_000 },
      { type: 'balance', at: 1_005 },
      { type: 'withdrawal', amount: 500, at: 1_005 },
      { type: 'withdrawal_failed', amount: 500, reason: 'cash_unavailable', at: 1_005 },
      { type: 'withdrawal_failed', amount: 800, reason: 'insufficient_funds', at: 1_005 },
    ]);
  });
});
