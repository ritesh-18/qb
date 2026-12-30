# 053 · Layered config loader: Solution and analysis

## Why interviewers ask this

- **Every service has one, and most are buggy.** A config loader looks trivial until a string `"false"` turns on a feature (because `"false"` is truthy), a port arrives as `"8080 "`, or a database password ends up in the logs. Interviewers use it to see whether you think about these real failures.
- **It tests careful recursive code.** Deep merge, path walking and diffing two trees all need clean recursion and attention to edge cases (arrays, `undefined`, `null`, mutation of inputs).
- **It has security and operations angles.** Prototype pollution through `__proto__` keys has caused real CVEs in popular merge libraries (lodash's `merge` among them). Secret redaction and safe hot reload are what keep production incidents small.

**At SDE-2 level, they expect you to:** produce correct precedence and coercion quickly, collect all validation errors instead of failing on the first, and reason about what happens when a reload is invalid (keep the old config, don't crash).

## The key idea

Configuration is a stack of layers, each overriding the one below:

```
   env vars        APP_DB__HOST=db.env           highest priority
   config file     { db: { host: "db.file" } }
   defaults        { port: 3000, db: { host: "localhost", port: 5432 } }
   ───────────────────────────────────────────────
   result          { port: 3000, db: { host: "db.env", port: 5432 } }
```

This ordering follows the twelve-factor app rule: deploy-specific values come from the environment, so the same build runs in every environment.

Environment variables are flat strings, so you need a naming convention for nesting. Double underscore for nesting and single underscore for words (`APP_DB__MAX_CONNECTIONS` → `db.maxConnections`) is the convention .NET configuration uses, and it avoids the ambiguity of single underscores.

Everything from env is a string, so a **schema** turns strings into the types your code expects, and fails loudly at startup if something is wrong.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Merge layers, env mapping | Pure functions. Objects merge, arrays replace, inputs never mutated. Skip `__proto__`. |
| L2 | Schema coercion and required keys | Coerce per path. Collect all issues, then throw one `ConfigError`. |
| L3 | Hot reload, change events, redaction | Load the new config fully before swapping. Diff leaf paths. Redact by schema flag and by key name. |

### Why arrays replace instead of merging

If defaults say `hosts: ['a', 'b']` and production says `hosts: ['c']`, the operator means "only c". Concatenating would silently keep `a` and `b`. Merging arrays by index is even worse. Replacing is what most loaders do.

### Why collect every error

If a deployment has five wrong settings, failing on the first one means five deploy-fix-redeploy cycles. Listing all problems at once saves real time during an incident.

### Why validate before swapping on reload

Hot reload is risky: someone edits a file, makes a typo, and the service picks it up. The safe pattern is to **build and validate the new config completely, then swap a single reference**. If anything throws, the old config is untouched. The reference solution gets this for free: `this.config = next` happens only after `this.load()` succeeds.

Freezing the snapshot means code that holds a reference can't accidentally modify shared config, and a reload replaces the whole object rather than mutating it under readers.

### Why redact by key name as well as schema

Schemas are incomplete. Someone adds `stripe.apiKey` to the file and forgets to mark it secret. A name-based safety net catches most of these. The trade-off is false positives: a key named `tokenizer` would be redacted too, which is a much smaller problem than leaking a key.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function mergeInto(target: PlainObject, src: PlainObject): void {
  for (const [key, value] of Object.entries(src)) {
    if (FORBIDDEN_KEYS.has(key) || value === undefined) continue;
    const existing = target[key];
    if (isPlainObject(value)) {
      const base: PlainObject = isPlainObject(existing) ? existing : {};
      target[key] = base;
      mergeInto(base, value);
    } else {
      target[key] = clone(value);           // arrays and scalars replace
    }
  }
}

function coerce(path, raw, type, issues) {
  // number: '8080 ' → 8080, '' → error, 'abc' → error
  // boolean: 'Yes' → true, 'off' → false, 'maybe' → error
  // json: string → JSON.parse, else pass through
}

reload(): ConfigChange[] {
  const next = this.load();                 // throws → old config stays
  const before = leaves(this.config, '', new Map());
  const after = leaves(next, '', new Map());
  const paths = [...new Set([...before.keys(), ...after.keys()])].sort();
  // ...build changes, redacting secret paths...
  this.config = next;                       // single swap
  if (changes.length > 0) for (const l of [...this.listeners]) { try { l(changes); } catch (e) { this.opts.onListenerError?.(e); } }
  return changes;
}
```

`deepMerge` starts from a fresh `{}` and clones every value it copies, so the result never shares nested objects with an input.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `deepMerge` | O(total keys across sources) | Each value is visited and cloned once. |
| `envToObject` | O(number of env vars × name length) | |
| `validate` | O(config size + schema size × path depth) | One clone, then one lookup per schema path. |
| `reload` | O(config size) | Flatten both trees, compare leaves, sort changed paths. |
| `dump` | O(config size) | |
| Space | O(config size) | The old and new config both exist briefly during reload. |

## Common mistakes

1. **`Boolean("false") === true`.** Coercing with `Boolean()` or `!!` turns every non-empty string into `true`. Use an explicit list of accepted words.
2. **`Number("") === 0`.** An empty env var silently becomes port 0. Reject empty strings explicitly.
3. **Mutating the defaults object.** A merge that writes into the first source changes your defaults for every later call, including other tests.
4. **Prototype pollution.** Merging untrusted JSON with a key `__proto__` can add properties to every object in the process. Skip dangerous keys.
5. **Swapping config before validating it.** A bad reload then takes down a running service. Build, validate, then swap.
6. **Calling listeners once per changed key.** Listeners then see half-applied state (the host has changed but the port hasn't yet). Batch the changes.
7. **Logging the config at startup without redaction.** This is one of the most common ways secrets end up in log storage.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| deepMerge merges nested objects | The basic precedence rule. |
| arrays replace, undefined does not override | Two of the subtle merge rules. |
| does not mutate its inputs | Catches mistake 3. |
| ignores `__proto__` keys | Catches mistake 4, using `JSON.parse` to create a real own `__proto__` key. |
| envToObject mapping | Prefix filter, `__` nesting, camelCase, skipping bad names. |
| coerces env strings | Trimming, `Yes` → true, JSON parsing. |
| reports every problem at once | All four issues collected, with the exact `required` message. |
| rejects empty strings for numbers | Catches mistake 2. |
| reload emits one batch of sorted changes | Leaf diffing, added keys, arrays compared by value, a single listener call. |
| invalid reload keeps the old config | Catches mistake 5. |
| secrets redacted | Schema flag and name pattern, in both events and `dump()`, while `get()` stays real. |
| throwing listener | Listener isolation. |

## How to test

```bash
cd practice/sde
npm test -- 053
npx vitest 053                  # watch mode
npx vitest run 053 -t "L2"      # one level
npm run test:solution -- 053
```

## Follow-up questions to expect

- **"How do you detect the file changed?"** `fs.watch` (inotify on Linux) with debouncing, because editors often write a file in several steps. In Kubernetes, ConfigMaps mounted as volumes are updated through a symlink swap, so watch the directory, not the file. Polling the file's modification time every few seconds is a simple fallback.
- **"How do you roll config changes out safely across 200 servers?"** Treat config like code: version it, review it, and roll it out gradually with health checks, the same as a deploy. Centralised systems such as Consul, etcd, AWS AppConfig or a feature-flag service push changes with staged rollouts and quick rollback.
- **"Some settings can't change at runtime."** Mark them in the schema as `reloadable: false`. On reload, if one changes, keep the old value and log a warning that a restart is needed. A database pool size is a typical example.
- **"Where should secrets live?"** Not in config files in git. Use a secret manager (Vault, AWS Secrets Manager) and inject at runtime, ideally short-lived credentials. Redaction is the last line of defence, not the main one.
- **"How would you type this?"** Use a schema library like Zod to declare the shape once and infer the TypeScript type from it, so `config.db.port` is a `number` at compile time and validated at runtime.
