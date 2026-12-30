import { describe, expect, it } from 'vitest';
import { ConfigError, DEFAULT_CONFIG, deepMerge, loadConfig } from '../src/index';

describe('checks: env values get the type of the setting they override', () => {
  it('APP__DB__RETRIES=3 gives the number 3 when the default is 0', () => {
    const config = loadConfig({ env: { APP__DB__RETRIES: '3' } });
    expect(config.db.retries).toBe(3);
    expect(config.db.retries + 1).toBe(4);
  });

  it('a feature that defaults to off stays off with "false"', () => {
    expect(loadConfig({ env: { APP__FEATURES__UPI_AUTOPAY: 'false' } }).features.upiAutopay).toBe(false);
    expect(loadConfig({ env: { APP__FEATURES__UPI_AUTOPAY: 'true' } }).features.upiAutopay).toBe(true);
  });

  it('db.ssl can be turned on from the environment', () => {
    const config = loadConfig({ file: { env: 'production' }, env: { APP__DB__PASSWORD: 's3cret', APP__DB__SSL: 'yes' } });
    expect(config.db.ssl).toBe(true);
  });

  it('rejects a junk value for a boolean that defaults to false', () => {
    expect(() => loadConfig({ env: { APP__DB__SSL: 'enabled' } })).toThrow(ConfigError);
  });
});

describe('checks: edge cases for the visible fixes', () => {
  it('deepMerge does not modify either input', () => {
    const target = { db: { host: 'a' }, list: [1, 2, 3] };
    const source = { db: { host: 'b' }, list: [9] };
    const result = deepMerge(target, source);
    expect(result).toEqual({ db: { host: 'b' }, list: [9] });
    expect(target).toEqual({ db: { host: 'a' }, list: [1, 2, 3] });
  });

  it('DEFAULT_CONFIG is unchanged after many loads', () => {
    const before = structuredClone(DEFAULT_CONFIG);
    loadConfig({ file: { server: { port: 1 }, cors: { origins: [] } }, env: { APP__DB__NAME: 'x' } });
    loadConfig({ file: { features: { newCheckout: false } } });
    expect(DEFAULT_CONFIG).toEqual(before);
  });

  it('an env list overrides a file list, and both replace the default', () => {
    const config = loadConfig({ file: { cors: { origins: ['https://file.in'] } }, env: { APP__CORS__ORIGINS: 'https://env.in' } });
    expect(config.cors.origins).toEqual(['https://env.in']);
  });

  it('"0" turns a default-on feature off', () => {
    expect(loadConfig({ env: { APP__FEATURES__NEW_CHECKOUT: '0' } }).features.newCheckout).toBe(false);
  });
});
