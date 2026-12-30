import { describe, it, expect, vi } from 'vitest';
import {
  deepMerge,
  envToObject,
  getPath,
  loadConfig,
  validate,
  ConfigError,
  ConfigManager,
  REDACTED,
  type PlainObject,
  type Env,
  type Schema,
} from '../src/index';

describe('L1 · merge defaults, file and env', () => {
  it('deepMerge merges nested objects, later sources win', () => {
    const out = deepMerge(
      { db: { host: 'localhost', port: 5432 }, debug: false },
      { db: { host: 'db.internal' }, name: 'svc' },
    );
    expect(out).toEqual({ db: { host: 'db.internal', port: 5432 }, debug: false, name: 'svc' });
  });

  it('arrays replace instead of concatenating, and undefined does not override', () => {
    const out = deepMerge({ hosts: ['a', 'b'], level: 'info' }, { hosts: ['c'], level: undefined });
    expect(out).toEqual({ hosts: ['c'], level: 'info' });
  });

  it('does not mutate its inputs', () => {
    const a = { db: { host: 'a' } };
    const b = { db: { port: 1 } };
    const out = deepMerge(a, b);
    (out.db as PlainObject).host = 'changed';
    expect(a).toEqual({ db: { host: 'a' } });
    expect(b).toEqual({ db: { port: 1 } });
  });

  it('ignores __proto__ keys (no prototype pollution)', () => {
    const evil = JSON.parse('{"__proto__": {"polluted": true}, "ok": 1}') as PlainObject;
    const out = deepMerge({}, evil);
    expect(out).toEqual({ ok: 1 });
    expect(({} as PlainObject).polluted).toBeUndefined();
  });

  it('envToObject maps prefixed vars to nested camelCase keys', () => {
    const env: Env = {
      APP_PORT: '8080',
      APP_DB__HOST: 'db.prod',
      APP_DB__MAX_CONNECTIONS: '20',
      OTHER_VAR: 'ignored',
      APP_EMPTY__: 'skipped',
      APP_UNDEFINED: undefined,
    };
    expect(envToObject(env, 'APP_')).toEqual({ port: '8080', db: { host: 'db.prod', maxConnections: '20' } });
  });

  it('loadConfig layers defaults < file < env', () => {
    const cfg = loadConfig({
      defaults: { port: 3000, db: { host: 'localhost', port: 5432 } },
      file: { db: { host: 'db.file' } },
      env: { SVC_DB__HOST: 'db.env' },
      envPrefix: 'SVC_',
    });
    expect(cfg).toEqual({ port: 3000, db: { host: 'db.env', port: 5432 } });
    expect(getPath(cfg, 'db.host')).toBe('db.env');
    expect(getPath(cfg, 'db.missing.deep')).toBeUndefined();
  });
});

describe('L2 · coercion and validation', () => {
  const schema: Schema = {
    port: { type: 'number', required: true },
    debug: { type: 'boolean' },
    'db.host': { type: 'string', required: true },
    'features.flags': { type: 'json' },
  };

  it('coerces env strings to the declared types', () => {
    const cfg = loadConfig({
      defaults: { db: { host: 'localhost' } },
      env: { APP_PORT: ' 8080 ', APP_DEBUG: 'Yes', APP_FEATURES__FLAGS: '{"beta":true}' },
      schema,
    });
    expect(cfg).toEqual({ port: 8080, debug: true, db: { host: 'localhost' }, features: { flags: { beta: true } } });
  });

  it('accepts values that already have the right type', () => {
    const cfg = validate({ port: 1, debug: false, db: { host: 'h' } }, schema);
    expect(cfg.port).toBe(1);
    expect(cfg.debug).toBe(false);
  });

  it('reports every problem at once in ConfigError.issues', () => {
    try {
      validate({ port: 'eighty', debug: 'maybe', features: { flags: '{bad json' } }, schema);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigError);
      const issues = (err as ConfigError).issues;
      expect(issues).toHaveLength(4);
      expect(issues.some((i) => i.startsWith('port'))).toBe(true);
      expect(issues.some((i) => i.startsWith('debug'))).toBe(true);
      expect(issues).toContain('db.host: required');
      expect(issues.some((i) => i.startsWith('features.flags'))).toBe(true);
    }
  });

  it('rejects empty strings for numbers and wrong non-string types', () => {
    expect(() => validate({ port: '', db: { host: 'h' } }, schema)).toThrow(ConfigError);
    expect(() => validate({ port: 1, db: { host: 42 } }, schema)).toThrow(/db\.host/);
  });

  it('does not mutate the input when coercing', () => {
    const input = { port: '9000', db: { host: 'h' } };
    validate(input, schema);
    expect(input.port).toBe('9000');
  });
});

describe('L3 · hot reload, change events, redaction', () => {
  function setup(initialFile: PlainObject) {
    let file = initialFile;
    let env: Env = {};
    const schema: Schema = {
      port: { type: 'number', required: true },
      'db.password': { type: 'string', secret: true },
      'db.dsn': { type: 'string', secret: true },
    };
    const mgr = new ConfigManager({
      defaults: { port: 3000, db: { host: 'localhost' } },
      schema,
      readFile: () => file,
      readEnv: () => env,
    });
    return {
      mgr,
      setFile: (f: PlainObject) => {
        file = f;
      },
      setEnv: (e: Env) => {
        env = e;
      },
    };
  }

  it('loads on construction and exposes get() and a frozen snapshot', () => {
    const { mgr } = setup({ db: { host: 'db1' } });
    expect(mgr.get('db.host')).toBe('db1');
    expect(mgr.get('port')).toBe(3000);
    const snap = mgr.snapshot();
    expect(Object.isFrozen(snap)).toBe(true);
    expect(Object.isFrozen(snap.db)).toBe(true);
  });

  it('reload emits one batch of sorted leaf changes', () => {
    const { mgr, setFile, setEnv } = setup({ db: { host: 'db1' }, tags: ['a'] });
    const listener = vi.fn();
    mgr.onChange(listener);
    setFile({ db: { host: 'db2' }, tags: ['a'], extra: true });
    setEnv({ APP_PORT: '4000' });
    const changes = mgr.reload();
    expect(changes).toEqual([
      { path: 'db.host', oldValue: 'db1', newValue: 'db2' },
      { path: 'extra', oldValue: undefined, newValue: true },
      { path: 'port', oldValue: 3000, newValue: 4000 },
    ]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(changes);
    expect(mgr.get('port')).toBe(4000);
  });

  it('no listener call when nothing changed, and unsubscribe works', () => {
    const { mgr, setFile } = setup({ db: { host: 'db1' } });
    const listener = vi.fn();
    const off = mgr.onChange(listener);
    expect(mgr.reload()).toEqual([]);
    expect(listener).not.toHaveBeenCalled();
    off();
    setFile({ db: { host: 'db9' } });
    mgr.reload();
    expect(listener).not.toHaveBeenCalled();
  });

  it('an invalid reload throws and keeps the old config', () => {
    const { mgr, setEnv } = setup({});
    const listener = vi.fn();
    mgr.onChange(listener);
    setEnv({ APP_PORT: 'not-a-number' });
    expect(() => mgr.reload()).toThrow(ConfigError);
    expect(mgr.get('port')).toBe(3000);
    expect(listener).not.toHaveBeenCalled();
  });

  it('secrets are redacted in change events and dump()', () => {
    const { mgr, setFile } = setup({ db: { password: 'hunter2', dsn: 'postgres://u:p@h/db' }, apiKey: 'k-123' });
    expect(mgr.get('db.password')).toBe('hunter2'); // the app still sees the real value
    expect(mgr.dump()).toEqual({
      port: 3000,
      db: { host: 'localhost', password: REDACTED, dsn: REDACTED },
      apiKey: REDACTED, // matched by key name even without a schema entry
    });
    setFile({ db: { password: 'new-pass', dsn: 'postgres://u:p@h/db' }, apiKey: 'k-123' });
    expect(mgr.reload()).toEqual([{ path: 'db.password', oldValue: REDACTED, newValue: REDACTED }]);
  });

  it('a throwing listener does not stop other listeners', () => {
    let file: PlainObject = { a: 1 };
    const onListenerError = vi.fn();
    const mgr = new ConfigManager({ readFile: () => file, readEnv: () => ({}), onListenerError });
    const good = vi.fn();
    mgr.onChange(() => {
      throw new Error('boom');
    });
    mgr.onChange(good);
    file = { a: 2 };
    mgr.reload();
    expect(good).toHaveBeenCalledTimes(1);
    expect(onListenerError).toHaveBeenCalledWith(expect.objectContaining({ message: 'boom' }));
  });
});
