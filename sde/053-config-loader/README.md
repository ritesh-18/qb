# 053 · Layered config loader

**Topic:** configuration, twelve-factor apps, validation, observability hygiene · **Asked at:** Razorpay, Zerodha, Atlassian, Stripe, platform and infra teams

Build the config loader every service needs: merge defaults, a config file and environment variables; coerce and validate the result; then support hot reload with change events and a safe dump that never prints secrets. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 053                # your code
npm run test:solution -- 053   # the reference solution
```

---

## L1 · Merge defaults + file + env

```ts
const cfg = loadConfig({
  defaults: { port: 3000, db: { host: 'localhost', port: 5432 } },
  file: { db: { host: 'db.file' } },
  env: { SVC_DB__HOST: 'db.env' },
  envPrefix: 'SVC_',
});
// { port: 3000, db: { host: 'db.env', port: 5432 } }
getPath(cfg, 'db.host'); // 'db.env'
```

- `deepMerge(...sources)` returns a **new** object. Later sources win.
  - Plain objects merge recursively. Arrays and all other values **replace** (no concatenation).
  - A value of `undefined` in a later source does not override an earlier value.
  - Never mutate the inputs: changing the result must not change any source (clone arrays and nested objects).
  - Skip the keys `__proto__`, `constructor` and `prototype` (prototype pollution).
- `envToObject(env, prefix = 'APP_')` turns environment variables into a nested object.
  - Only names starting with `prefix` count. Strip the prefix, split on `__` (double underscore) for nesting, then turn each segment into camelCase: `APP_DB__MAX_CONNECTIONS` becomes `{ db: { maxConnections: ... } }`.
  - Skip variables whose value is `undefined` and names with an empty segment (such as `APP_EMPTY__`).
  - Values stay strings at this level.
- `getPath(obj, 'a.b.c')` reads a dotted path and returns `undefined` if any step is missing.
- `loadConfig({ defaults, file, env, envPrefix })` merges `defaults < file < env`. `envPrefix` defaults to `'APP_'`.

## L2 · Type coercion and required keys

Add an optional `schema` to `loadConfig`, and a function `validate(config, schema)` that returns a **new**, coerced config (the input is not mutated). A schema maps dotted paths to `{ type, required?, secret? }`.

- `type: 'number'`: numbers pass. Strings are trimmed and converted with `Number`. Empty strings and anything that isn't finite are errors.
- `type: 'boolean'`: booleans pass. Strings `true/false/1/0/yes/no/on/off` (any case, trimmed) convert.
- `type: 'string'`: must already be a string.
- `type: 'json'`: strings are parsed with `JSON.parse` (invalid JSON is an error). Non-strings pass unchanged.
- `required: true` and the value is `undefined`: the issue text is exactly `` `${path}: required` ``.
- Collect **every** problem, then throw one `ConfigError` (already defined in the starter) whose `issues` array has one string per problem, each starting with the path. Paths not in the schema pass through unchanged.

## L3 · Hot reload, change events, secret redaction

`new ConfigManager({ defaults?, schema?, envPrefix?, readFile, readEnv, onListenerError? })` loads immediately using `readFile()` and `readEnv()` (both injected so tests can change them).

- `get(path)` reads from the current config. `snapshot()` returns the current config, **deep-frozen**.
- `onChange(listener)` registers `listener(changes: ConfigChange[])` and returns an unsubscribe function.
- `reload(): ConfigChange[]` reads the sources again and computes the changes:
  - One change `{ path, oldValue, newValue }` per **leaf** path (a non-object value) that differs. Added keys have `oldValue: undefined`, removed keys `newValue: undefined`. Arrays are leaves and are compared by content.
  - Changes are sorted by path. Listeners are called **once** with the whole array, and only if it isn't empty.
  - If loading or validation throws, `reload` rethrows and the **old config stays active**. No listener is called.
  - A listener that throws doesn't stop the others. Pass its error to `onListenerError` if given.
- A path is **secret** if the schema marks it `secret: true`, or if any key in the path matches `/(password|secret|token|api_?key)/i`.
  - In change events, defined secret values are replaced with `REDACTED` (`'[REDACTED]'`).
  - `dump()` returns a deep copy of the config with every secret leaf replaced by `REDACTED`. `get()` still returns the real value.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
