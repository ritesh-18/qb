import { beforeEach, describe, expect, it } from 'vitest';
import { CurrencyConverter, RateService, UnsupportedCurrencyError, formatMoney, money, roundHalfEven } from '../src/index';
import { FakeProvider, ManualClock } from './helpers';

describe('rounding', () => {
  it('rounds non-halves to the nearest integer', () => {
    expect([2.4, 2.6, -2.4, -2.6, 7].map(roundHalfEven)).toEqual([2, 3, -2, -3, 7]);
  });

  it('rounds exact halves to the nearest even integer', () => {
    expect([0.5, 1.5, 2.5, 3.5, -2.5].map(roundHalfEven)).toEqual([0, 2, 2, 4, -2]);
  });
});

describe('formatting', () => {
  it('formats amounts with two decimals', () => {
    expect(formatMoney(money('USD', 123456))).toBe('1234.56 USD');
    expect(formatMoney(money('EUR', -50))).toBe('-0.50 EUR');
  });

  it('formats a three-decimal currency', () => {
    expect(formatMoney(money('KWD', 1234))).toBe('1.234 KWD');
  });

  it('refuses a fractional number of minor units', () => {
    expect(() => money('USD', 10.5)).toThrow(RangeError);
  });
});

describe('conversion', () => {
  let provider: FakeProvider;
  let converter: CurrencyConverter;
  let rates: RateService;

  beforeEach(() => {
    provider = new FakeProvider();
    rates = new RateService(provider, new ManualClock(0));
    converter = new CurrencyConverter(rates);
  });

  it('converts from the base currency', async () => {
    expect(await converter.convert(money('USD', 10_000), 'EUR')).toEqual({ currency: 'EUR', minor: 9200 });
    expect(await converter.convert(money('USD', 10_000), 'INR')).toEqual({ currency: 'INR', minor: 830_000 });
  });

  it('returns the same amount without fetching rates when the currency does not change', async () => {
    expect(await converter.convert(money('GBP', 4321), 'GBP')).toEqual({ currency: 'GBP', minor: 4321 });
    expect(provider.calls).toBe(0);
  });

  it('converts US dollars to yen', async () => {
    // $100.00 at 150 JPY per USD is ¥15,000. Yen has no minor unit.
    expect(await converter.convert(money('USD', 10_000), 'JPY')).toEqual({ currency: 'JPY', minor: 15_000 });
  });

  it('converts into the base currency without losing precision on large amounts', async () => {
    // EUR 1,000,000.00 at 1 / 0.92 = 1.0869565... USD per EUR
    expect(await converter.convert(money('EUR', 100_000_000), 'USD')).toEqual({ currency: 'USD', minor: 108_695_652 });
  });

  it('rejects an unknown currency', async () => {
    await expect(converter.convert(money('USD', 100), 'XYZ')).rejects.toBeInstanceOf(UnsupportedCurrencyError);
  });

  it('fetches rates once for many conversions', async () => {
    await converter.convert(money('USD', 100), 'EUR');
    await converter.convert(money('USD', 100), 'GBP');
    await Promise.all([converter.convert(money('USD', 1), 'INR'), converter.convert(money('USD', 2), 'INR')]);
    expect(provider.calls).toBe(1);
  });

  it('describes a rate for receipts', async () => {
    expect(await rates.describeRate('USD', 'EUR')).toBe('1 USD = 0.9200 EUR');
  });

  it('totals a basket line by line', async () => {
    const total = await converter.total([money('USD', 1000), money('USD', 2000)], 'EUR');
    expect(total).toEqual({ currency: 'EUR', minor: 2760 });
  });
});
