import { describe, expect, it } from 'vitest';
import { ConfigError, deepMerge, envOverrides, envPath, loadConfig, parseConfigFile, redactSecrets, DEFAULT_CONFIG, type Json } from '../src/index';

const base = DEFAULT_CONFIG as unknown as Json;

describe('merging', () => {
  it('merges nested objects key by key', () => {
    expect(deepMerge({ db: { host: 'a', port: 1 } }, { db: { port: 2 } })).toEqual({ db: { host: 'a', port: 2 } });
  });

  it('skips undefined values in the source', () => {
    expect(deepMerge({ a: 1 }, { a: undefined })).toEqual({ a: 1 });
  });

  it('a list in the config file replaces the default list', () => {
    const config = loadConfig({ file: { cors: { origins: ['https://shop.example.in'] } } });
    expect(config.cors.origins).toEqual(['https://shop.example.in']);
  });
});

describe('environment variables', () => {
  it('maps variable names to config paths', () => {
    expect(envPath('APP__DB__POOL_SIZE')).toEqual(['db', 'poolSize']);
    expect(envPath('APP__SERVER__REQUEST_TIMEOUT_MS')).toEqual(['server', 'requestTimeoutMs']);
    expect(envPath('HOME')).toBeNull();
  });

  it('converts numbers', () => {
    expect(envOverrides({ APP__SERVER__PORT: '9090' }, base)).toEqual({ server: { port: 9090 } });
  });

  it('rejects a number that is not a number', () => {
    expect(() => envOverrides({ APP__DB__POOL_SIZE: 'ten' }, base)).toThrow(ConfigError);
  });

  it('turns a feature off with "false"', () => {
    expect(envOverrides({ APP__FEATURES__NEW_CHECKOUT: 'false' }, base)).toEqual({ features: { newCheckout: false } });
  });

  it('reads a list as comma-separated values', () => {
    const env = { APP__CORS__ORIGINS: 'https://a.in, https://b.in' };
    expect(envOverrides(env, base)).toEqual({ cors: { origins: ['https://a.in', 'https://b.in'] } });
  });

  it('ignores variables without the prefix', () => {
    expect(envOverrides({ PATH: '/usr/bin', NODE_ENV: 'test' }, base)).toEqual({});
  });
});

describe('loading', () => {
  it('returns the defaults when there is no file or env', () => {
    expect(loadConfig()).toEqual(DEFAULT_CONFIG);
  });

  it('a config file overrides the defaults', () => {
    const config = loadConfig({ file: { db: { host: 'db.staging.internal' } } });
    expect(config.db).toMatchObject({ host: 'db.staging.internal', port: 5432 });
  });

  it('an environment variable overrides the config file', () => {
    const config = loadConfig({ file: { server: { port: 8000 } }, env: { APP__SERVER__PORT: '9000' } });
    expect(config.server.port).toBe(9000);
  });

  it('loading with a file does not affect a later load without one', () => {
    loadConfig({ file: { db: { host: 'db.mumbai.prod' } } });
    expect(loadConfig().db.host).toBe('localhost');
  });

  it('production requires a database password and SSL', () => {
    expect(() => loadConfig({ file: { env: 'production' } })).toThrow(/db.password is required.*db.ssl must be on/);
  });

  it('rejects a config file that is not a JSON object', () => {
    expect(() => parseConfigFile('[1, 2]')).toThrow(ConfigError);
    expect(() => parseConfigFile('{ port: 1 }')).toThrow(/not valid JSON/);
  });

  it('hides secrets when logging', () => {
    const config = loadConfig({ file: { db: { password: 'hunter2' } } });
    expect(redactSecrets(config)).toMatchObject({ db: { password: '***', host: 'localhost' } });
  });
});
