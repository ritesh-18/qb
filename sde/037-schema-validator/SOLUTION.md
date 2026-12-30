# 037 · Mini schema validator (zod-like): Solution and analysis

## Why interviewers ask this

- **Every API boundary needs validation.** Request bodies, webhook payloads, environment variables, messages from a queue and LLM outputs all arrive as `unknown`. Libraries like zod, Joi, Yup, io-ts and class-validator exist because hand-written `if` checks get long and inconsistent.
- **It's a design question in disguise.** The interesting part is the shape of the API: small schemas that **compose** (objects of arrays of unions), immutable chaining (`.optional().default(3)`), and error reporting that tells the user exactly which field is wrong.
- **It tests real TypeScript skill.** "Write the schema once and get the type for free" needs generics, conditional types and mapped types. Teams that use TypeScript on the backend care about this.

**At SDE-2 level, they expect you to:** design a composable `Schema<T>` with one internal "run" function, collect all issues with paths, explain why chaining returns new schemas, and be able to read (and roughly write) the `Infer` type. Writing perfect mapped types under time pressure is a bonus.

## The key idea

Every schema is a function `(input, path) → ok(value) | fail(issues)` wrapped in a class that adds helper methods. Composite schemas call their children's functions with a longer path.

```
s.object({ users: s.array(s.object({ email: s.string() })) })

run(input, [])
 └─ object: for key "users" → run(input.users, ['users'])
     └─ array: for index 1  → run(input.users[1], ['users', 1])
         └─ object: "email" → run(…, ['users', 1, 'email'])
             └─ string: fail → { path: ['users', 1, 'email'], message: 'Expected string, received number' }
```

Methods like `.optional()`, `.refine()`, `.default()` and `.transform()` don't change the schema. They **wrap** it in a new schema whose function calls the old one first. That's the decorator pattern, and it's why `const Name = s.string(); const OptName = Name.optional();` leaves `Name` unchanged.

On the type side, `Schema<T>` carries `T` in a type-only field `_output`, and `Infer<S> = S['_output']`. Each wrapper changes `T`: `optional()` gives `T | undefined`, `transform(fn)` gives `ReturnType<fn>`, and `object(shape)` maps the shape's schemas to their output types.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Primitives, `object`, `parse`, `safeParse` | One `Runner<T>` per schema returning a result object, not throwing. Throwing only happens at the outer `parse`. |
| L2 | `array`, `optional`, `literal`, `union`, `refine`, paths | Children get `[...path, key]`. Objects and arrays collect issues from every child. Union returns the first success. |
| L3 | `Infer`, `default`, `transform` | Wrappers that change the output type. `ObjectOutput` splits keys into required and optional using `undefined extends T`. |

### Results instead of exceptions inside

If each child threw on failure, an object could only report its first bad field. Returning `{ ok: false, issues }` lets the object keep going and gather everything. Users fixing a form want all errors at once. This also avoids the cost of building stack traces for every failed field.

### Why is a missing optional key left out?

`{ name: 'x' }` and `{ name: 'x', bio: undefined }` are different in JavaScript (`'bio' in obj`, `Object.keys`, `JSON.stringify` all differ). Keeping missing keys missing means `parse` doesn't invent data. The solution checks `Object.hasOwn(input, key)` and only writes the key if it was present or the child produced a value (for example, from a default).

### How `ObjectOutput` works

```ts
type OptionalKeys<S> = { [K in keyof S]: undefined extends Infer<S[K]> ? K : never }[keyof S];
```

For each key, ask "can this schema produce `undefined`?". If yes, keep the key name, otherwise `never`. Indexing with `[keyof S]` turns the object of names into a union of names. Then build `{ required keys: T } & { optional keys?: T }` and `Simplify` it so editors show one clean object type.

### Union: first match wins

It's simple and predictable, but it means order matters: `s.union([s.number(), s.literal(1)])` never reaches the literal. zod also offers `discriminatedUnion`, which looks at a tag field first and gives much better error messages. Mention it.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export class Schema<T> {
  declare readonly _output: T;
  constructor(private readonly runner: Runner<T>) {}

  parse(input: unknown): T {
    const r = this.runner(input, []);
    if (!r.ok) throw new ValidationError(r.issues);
    return r.value;
  }

  refine(check: (value: T) => boolean, message = 'Invalid value'): Schema<T> {
    return new Schema<T>((input, path) => {
      const r = this.runner(input, path);
      if (!r.ok) return r;
      return check(r.value) ? r : fail(path, message);
    });
  }
}

function object<S extends Shape>(shape: S): Schema<ObjectOutput<S>> {
  return new Schema((input, path) => {
    if (!isPlainObject(input)) return typeIssue('object', input, path);
    const out: Record<string, unknown> = {};
    const issues: Issue[] = [];
    for (const [key, schema] of Object.entries(shape)) {
      const present = Object.hasOwn(input, key);
      const r = schema._run(present ? input[key] : undefined, [...path, key]);
      if (!r.ok) issues.push(...r.issues);
      else if (present || r.value !== undefined) out[key] = r.value;
    }
    return issues.length ? { ok: false, issues } : ok(out as ObjectOutput<S>);
  });
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `parse` | O(size of input covered by the schema) | Each value is visited once per schema that looks at it. |
| `union` | O(members × size) | Each member may walk the whole value before failing. |
| Path building | O(depth) per child | `[...path, key]` copies. A linked list of path parts would avoid this for very deep data. |
| Space | O(output + issues) | |

## Common mistakes

1. **Throwing on the first error**, so a form with 5 bad fields needs 5 round trips to fix.
2. **Mutating the schema in `.optional()`** (setting a flag on `this`), which changes every other place that uses the same schema.
3. **`typeof x === 'object'` for objects**, which lets `null` and arrays through.
4. **Accepting `NaN` as a number.** `typeof NaN === 'number'`, and `NaN` then breaks every calculation downstream.
5. **Returning the input object** instead of a new one, so unknown keys (like `isAdmin: true`) reach your database. Stripping unknown keys is a security feature (mass assignment).
6. **Sharing one default object** across parses: one request pushes into the default array and the next request sees it.
7. **Running `refine` on invalid input**, which crashes the check function (`v.length` on a number).

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| primitives pass and fail | Exact messages, `NaN`, `null`, `Required` (mistake 4). |
| objects strip keys, new object | Mistake 5. |
| objects collect every issue | Mistake 1. |
| safeParse | Never throws; error message format. |
| arrays with index paths | Paths include numbers. |
| optional keeps missing keys missing | The `'bio' in out` check. |
| union, literal, discriminated shapes | First match wins and the failure message. |
| refine order and default message | Mistake 7, checked with a spy. |
| deep paths | Paths compose through every level. |
| `Infer` types | Compile-time check with `expectTypeOf` (fails `tsc` if wrong). |
| default | Missing values filled, key becomes required in the type. |
| default copied | Mistake 6. |
| transform, refine after transform | Output type changes and chaining order. |

## How to test

```bash
cd practice/sde
npm test -- 037
npx vitest 037                  # watch mode
npx vitest run 037 -t "L2"      # one level
npm run test:solution -- 037
npx tsc --noEmit -p .           # the type tests in L3 are checked here
```

## Follow-up questions to expect

- **"How would you validate async things, like 'email not already taken'?"** Add `parseAsync` and `refineAsync`. Keep sync and async paths separate so cheap checks don't pay for promises. Usually, uniqueness belongs in the database (a unique index), not the validator, because of race conditions.
- **"Generate OpenAPI or JSON Schema from these schemas."** Give each schema a `kind` and its parameters (shape, item, options) instead of only a closure, then walk the tree to emit JSON Schema. That's how `zod-to-json-schema` works, and why closures alone are limiting.
- **"It's slow on large payloads."** Compile the schema once into a specialised function (Ajv generates JavaScript code from JSON Schema), avoid copying paths until an error happens, and skip building output objects when you only need a yes/no answer.
- **"Error messages in Hindi and Tamil."** Return error **codes** plus parameters (`{ code: 'too_small', minimum: 3 }`) and translate at the edge. Hard-coded English strings don't localise.
- **"Validation vs parsing."** This library *parses*: it returns a typed, cleaned value. Passing the parsed value forward (and not the raw input) means the rest of the code never sees unchecked data. This idea is often called "parse, don't validate".
