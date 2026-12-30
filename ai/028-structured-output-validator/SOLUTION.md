# 028 · Structured Output Validator: Solution and analysis

## Why interviewers ask this

- **Every LLM feature that feeds code needs it.** Extraction ("pull the invoice fields out of this email"), classification, routing, tool arguments, UI generation. Libraries such as Instructor (Python), Zod with the Vercel AI SDK's `generateObject`, Pydantic AI and LangChain's output parsers all do the same three things this question asks for: validate against a schema, coerce a little, and retry with the errors.
- **It tests the boundary between "the model" and "your system".** Model output is untrusted input, like a web form. Treat it the same way: validate, give precise errors, don't silently guess.
- **The retry loop is an important AI pattern.** Feeding validation errors back to the model ("reflection" or "self-correction") fixes most failures in one extra call. Knowing when *not* to retry (network errors, a wrong schema) matters as much.

**What they expect from a 2-year AI engineer:** a recursive validator that returns all errors with paths (L1), an explicit, conservative set of coercions and correct defaults (L2), and a bounded retry loop that builds the right conversation and surfaces a useful error when it gives up (L3).

## The key idea

One recursive function does everything. It walks the value and the schema together, carries the **path**, and pushes errors into a shared list instead of throwing. Validation, defaults and coercion are just switches on that walk.

```
walk(value, schema, path):
  null and nullable?          -> ok
  coerce?                     -> maybe change '42' into 42
  wrong type?                 -> error at path, stop here
  string/number               -> length, range, pattern, enum
  array                       -> walk(item, items, path + [i])
  object                      -> for each property: default? required? walk(..., path + [key])
                                  then unknown keys
```

The retry loop is a conversation:

```
user:       Extract the person.
assistant:  {"name":"Asha"}                         <- attempt 1, invalid
user:       Your reply did not match ... Problems:
            - $.age: is required
            Reply again with only the corrected JSON.
assistant:  {"name":"Asha","age":31}                <- attempt 2, valid
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Validation with paths and codes | Collect all errors; stop descending at a type error; stable order. |
| L2 | Defaults, coercion | Build a new value; `structuredClone` defaults; coerce before the type check; only lossless rules. |
| L3 | Retry with feedback | Copy the history; add the model's answer and the errors as messages; bounded attempts; typed final error. |

**Why error codes as well as messages.** Messages are for the model and humans. Codes are for your code: you can count `required` failures per field in your metrics, or decide that `unknown_property` is harmless and strip it.

**Why stop at a type error.** If `tags` is a string, reporting "item 0 is not a string" is nonsense. One clear error per wrong value keeps the feedback short.

**Which coercions are safe.** `'42'` → `42` and `'true'` → `true` don't lose information, and models produce them all the time. `'2.5'` → integer would lose information, and `'yes'` → `true` is a guess. The rule: coerce only when the meaning is certain, and send everything else back to the model.

**Why `structuredClone` the default.** If two results share the same `[]` default and one caller pushes into it, the other caller's data changes. It's the same bug as Python's mutable default arguments. The test checks this.

**Why not retry on LLM errors here.** A rate limit or timeout is a transport problem, handled by a retry-with-backoff layer around the client (with jitter and `Retry-After`). Mixing it into the validation loop makes both worse: you'd burn validation attempts on network errors.

**Why include the model's own answer in the retry.** The model sees what it wrote and what was wrong, so it can edit it. Without it, the model regenerates from scratch and may make a different mistake.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The heart of the walk:

```ts
function walk(value: unknown, schema: Schema, path: Path, opts: Opts, errors: ValidationError[]): unknown {
  if (value === null && schema.nullable) return null;
  const v = opts.coerce ? coerceValue(value, schema.type) : value;
  if (!matchesType(v, schema.type)) {
    errors.push({ path, code: 'type', message: `expected ${schema.type}, got ${typeName(value)}` });
    return value;
  }
  switch (schema.type) {
    // string / number: constraint checks
    case 'array':
      return (v as unknown[]).map((item, i) => walk(item, schema.items, [...path, i], opts, errors));
    case 'object': {
      const out: Record<string, unknown> = {};
      for (const [key, sub] of Object.entries(schema.properties)) {
        let item = (v as Record<string, unknown>)[key];
        if (item === undefined && opts.defaults && sub.default !== undefined) item = structuredClone(sub.default);
        if (item === undefined) { /* required? */ continue; }
        out[key] = walk(item, sub, [...path, key], opts, errors);
      }
      // unknown keys: error or copy
      return out;
    }
  }
}
```

The retry loop:

```ts
const history = [...opts.messages];
for (let attempt = 1; attempt <= maxAttempts; attempt++) {
  output = await opts.llm([...history]);          // an LLM error propagates: no retry here
  // JSON.parse -> invalid_json error, or parse(value, schema, { coerce })
  if (res.ok) return { data: res.data, attempts: attempt };
  history.push({ role: 'assistant', content: output });
  history.push({ role: 'user', content: `${FEEDBACK_HEADER}\n${formatErrors(errors)}\n${FEEDBACK_FOOTER}` });
}
throw new StructuredOutputError(maxAttempts, errors, output);
```

## Complexity

- **validate / parse:** O(size of the value + size of the schema). `pattern` builds a `RegExp` per check; cache compiled patterns if you validate many values.
- **generateStructured:** up to `maxAttempts` LLM calls. The history grows by two messages per failed attempt, so the token cost of attempt `k` is roughly the original prompt plus `k−1` answers and error lists. This is why attempts should stay low (2 to 3).

## Common mistakes

1. Throwing on the first error, so the model fixes one problem per retry.
2. Treating `typeof x === 'object'` as "is an object" and accepting `null` and arrays.
3. Using `Number(x)` for coercion: `Number('')` is `0`, `Number(' ')` is `0`, and `Number('0x10')` is `16`. Use a strict pattern.
4. Sharing default objects between results.
5. Mutating the input while filling defaults, which surprises callers who log the raw output.
6. Retrying forever, or retrying transport errors inside the validation loop.
7. Mutating the caller's `messages` array, which leaks retry messages into the stored conversation.
8. Losing the last error when giving up. Without it, the failure is impossible to debug from logs.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| formatPath | Path notation used in every message. |
| valid object | No false positives, including `nullable`. |
| type errors, no descent, `array` vs `object` | Type rules and the stop-at-type-error rule. |
| required and unknown properties | Object rules and error order. |
| length, range, pattern, enum, array size | Each constraint code. |
| nested item paths, null not nullable | Index paths and the `nullable` flag. |
| defaults are deep-copied | The shared-default bug. |
| no coercion unless asked | `validate` and `parse` defaults are strict. |
| safe coercions | Numbers, integers, booleans, strings. |
| unsafe coercions refused | `'2.5'`, `'twelve'`, `'yes'` stay errors. |
| constraints after coercion, input unchanged | Ordering of steps and immutability. |
| extra keys kept | `additionalProperties` default. |
| first valid answer | No unnecessary calls; coercion and defaults in the loop. |
| errors fed back | The exact conversation shape on retry. |
| invalid JSON fed back | JSON errors become feedback too. |
| gives up with details | Bounded attempts and a useful typed error. |
| caller messages untouched; formatErrors | No leaking state. |
| maxAttempts validation; LLM error not retried | Separation of concerns. |

## How to test

```bash
cd practice/ai
npm test -- 028
npx vitest 028                  # watch mode
npx vitest run 028 -t "L3"      # one level
npm run test:solution -- 028
```

## Follow-up questions to expect

- **"Would you write this or use a library?"** Use Zod, Ajv or Pydantic in production: they are tested and support far more of JSON Schema. Writing it once shows you understand what they do, which helps when you debug them or pick the right options (coercion, strictness).
- **"How does this relate to the provider's structured output mode?"** Strict schema modes guarantee the shape (types, required fields) but not business rules such as "end date after start date" or "email belongs to our domain". Keep validation for those, and keep the retry loop for semantic errors.
- **"What if the model keeps failing the same field?"** Look at the logs grouped by error code and path. Usually the field description is unclear, the schema is too strict, or the information isn't in the input. In that last case, make the field nullable and let the model say "unknown" instead of inventing a value.
- **"How do you keep retries cheap?"** Few attempts, short error messages, and sometimes a cheaper model for the repair. For large outputs, ask the model to fix only the broken fields and merge them back.
- **"How do you test this with real models?"** A small evaluation set of real inputs with expected outputs, run in CI against the prompt and schema. Track first-try success rate, final success rate and average attempts per model version.
