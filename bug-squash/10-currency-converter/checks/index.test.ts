import { describe, expect, it } from 'vitest';
import { CurrencyConverter, RateService, money } from '../src/index';
import { FakeProvider, ManualClock, RATES } from '../tests/helpers';

const HOUR = 60 * 60 * 1000;

describe('checks: currency converter', () => {
  it('picks up new rates after the cache ttl', async () => {
    const provider = new FakeProvider(RATES, { base: 'USD', rates: { ...RATES.rates, EUR: 0.95 } });
    const clock = new ManualClock(0);
    const converter = new CurrencyConverter(new RateService(provider, clock, HOUR));
    expect((await converter.convert(money('USD', 10_000), 'EUR')).minor).toBe(9200);
    clock.advance(HOUR + 1);
    expect((await converter.convert(money('USD', 10_000), 'EUR')).minor).toBe(9500);
    expect(provider.calls).toBe(2);
  });

  it('tries the provider again after a failed refresh', async () => {
    const provider = new FakeProvider();
    provider.failNext = 1;
    const converter = new CurrencyConverter(new RateService(provider, new ManualClock(0)));
    await expect(converter.convert(money('USD', 100), 'EUR')).rejects.toThrow('unavailable');
    expect((await converter.convert(money('USD', 10_000), 'EUR')).minor).toBe(9200);
  });

  it('computes cross rates between two non-base currencies', async () => {
    const converter = new CurrencyConverter(new RateService(new FakeProvider(), new ManualClock(0)));
    // 1 GBP = 0.92 / 0.80 = 1.15 EUR
    expect(await converter.convert(money('GBP', 10_000), 'EUR')).toEqual({ currency: 'EUR', minor: 11_500 });
  });

  it('converts yen back to dollars', async () => {
    const converter = new CurrencyConverter(new RateService(new FakeProvider(), new ManualClock(0)));
    expect(await converter.convert(money('JPY', 15_000), 'USD')).toEqual({ currency: 'USD', minor: 10_000 });
  });

  it('rounds a half-cent conversion to even', async () => {
    const provider = new FakeProvider({ base: 'USD', rates: { EUR: 0.125 } });
    const converter = new CurrencyConverter(new RateService(provider, new ManualClock(0)));
    expect((await converter.convert(money('USD', 100), 'EUR')).minor).toBe(12);
    expect((await converter.convert(money('USD', 300), 'EUR')).minor).toBe(38); // 37.5 -> 38
  });
});
