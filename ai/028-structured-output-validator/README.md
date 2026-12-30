# 028 · Structured Output Validator

**Topic:** structured output, validation, retries · **Why it matters:** an LLM that returns `"age": "31"` or forgets a field will break the code downstream. A validator with clear errors, safe coercion and a retry loop is what makes LLM output safe to use as data. Think of it as a small Zod or Pydantic for model output.

Write your code in `src/index.ts`. The LLM is an injected async function, so the tests use scripted fakes.

```bash
npm test -- 028
npm run test:solution -- 028
```

The schema subset (see `src/index.ts` for the exact type): `string` (`minLength`, `maxLength`, `pattern`, `enum`), `number` / `integer` (`minimum`, `maximum`, `enum`), `boolean`, `array` (`items`, `minItems`, `maxItems`), `object` (`properties`, `required`, `additionalProperties`). Every schema may also have `default` and `nullable`.

```ts
type ValidationError = { path: Array<string | number>; code: ErrorCode; message: string };
```

---

## L1 · Validate

```ts
validate({ name: 'Asha', age: 200 }, personSchema);
// [{ path: ['age'], code: 'too_big', message: 'must be <= 150' }]
```

- `formatPath(path)`: `[]` → `'$'`, `['items', 2, 'price']` → `'$.items[2].price'`.
- `validate(value, schema)` returns **all** errors, in this order: walk the value depth-first; for an object, go through `properties` in schema order, then report unknown keys.
- If `value` is `null` and the schema is `nullable`, it's valid. Otherwise:
- **Type check** first. `integer` means `Number.isInteger`. `number` means a finite number. `object` excludes `null` and arrays. On a type error, record `code: 'type'`, message `` `expected ${schema.type}, got ${actual}` `` where `actual` is `null`, `array`, or `typeof value`. Then don't check anything inside that value.
- Codes for the other rules:
  - `required`: a required property is missing (`undefined`). Message `'is required'`. Path is the property's path.
  - `unknown_property`: a key not in `properties` when `additionalProperties === false`.
  - `too_short` / `too_long`: `minLength` / `maxLength` for strings, `minItems` / `maxItems` for arrays.
  - `too_small` / `too_big`: `minimum` / `maximum` (inclusive bounds).
  - `pattern`: the string doesn't match `new RegExp(pattern)`.
  - `enum`: the value is not in `enum`.
- Array items are validated at path `[..., index]`.
- `validate` does **not** apply defaults or coercion.

## L2 · Defaults and coercion

`parse(value, schema, { coerce?: boolean })` returns `{ ok: true, data }` or `{ ok: false, errors }`.

- Builds a **new** value. The input is never mutated.
- **Defaults:** when an object property is missing and its schema has `default`, use a deep copy (`structuredClone`) of the default. A filled default satisfies `required`.
- **Coercion** (only when `coerce: true`), applied before the type check:
  - a string matching `^-?\d+(\.\d+)?$` after trimming → number (for `number` and `integer`; `'2.5'` is still a type error for `integer`);
  - exactly `'true'` / `'false'` → boolean;
  - a number or boolean → string, via `String()`, when the schema wants a string.
  - Nothing else. `'twelve'`, `'yes'` stay type errors.
- Constraints (min, max, enum, ...) are checked **after** coercion.
- Keys not in `properties` are kept in `data` unless `additionalProperties === false` (then they are errors).

## L3 · Retry loop with the LLM

```ts
const { data, attempts } = await generateStructured({ llm, schema, messages, maxAttempts: 3 });
```

- `formatErrors(errors)`: one line per error, `` `- ${formatPath(path)}: ${message}` ``, joined with `\n`.
- `maxAttempts` defaults to 3. If it's not an integer ≥ 1, reject with a `RangeError`. `coerce` defaults to `true`.
- Each attempt: call `llm(history)`, where `history` starts as a **copy** of `messages`.
  - `JSON.parse` the reply. If that throws, the errors are `[{ path: [], code: 'invalid_json', message: 'invalid JSON: <message>' }]`.
  - Otherwise `parse` it with the schema. If it's valid, resolve `{ data, attempts }`.
  - On failure, append `{ role: 'assistant', content: <the reply> }` and then `{ role: 'user', content: FEEDBACK_HEADER + '\n' + formatErrors(errors) + '\n' + FEEDBACK_FOOTER }`.
- After `maxAttempts` failures, reject with `StructuredOutputError` (provided in the stub) carrying `attempts`, the last `errors` and the last raw output.
- If `llm` itself rejects (network, rate limit), don't retry here: reject with that error.
- Never mutate the caller's `messages` array.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
