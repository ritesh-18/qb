# 037 · Mini schema validator (zod-like)

**Topic:** API design, composition, TypeScript generics · **Asked at:** Vercel, Postman, Razorpay, CRED, Atlassian, any TypeScript-heavy backend team

Build a tiny version of [zod](https://zod.dev): small schema objects that validate unknown input, report every problem with its path, and give you the TypeScript type for free. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 037                  # your code
npm run test:solution -- 037     # the reference solution
```

The **types** in the stub are already written, because the tests check them at compile time. Your job is the runtime behaviour. In L3, read the types and make sure you understand how they work.

---

## L1 · Primitives, objects, parse

```ts
const User = s.object({ name: s.string(), age: s.number() });
User.parse({ name: 'Asha', age: 30, admin: true });   // { name: 'Asha', age: 30 }  (unknown keys stripped)
User.parse({ name: 1 });
// throws ValidationError with issues:
// [ { path: ['name'], message: 'Expected string, received number' },
//   { path: ['age'],  message: 'Required' } ]
```

- `s.string()`, `s.number()`, `s.boolean()` accept only that type. `NaN` is **not** a valid number.
- `s.object(shape)` accepts a plain object (not `null`, not an array). It validates each key in `shape` order, **collects all issues** (doesn't stop at the first), strips unknown keys, and returns a **new** object.
- Issue messages:
  - Input is `undefined`: `Required`.
  - Wrong type: `Expected <type>, received <actual>`, where `<actual>` is `null`, `array`, `nan`, or the `typeof` value.
- `schema.parse(input)` returns the parsed value or throws a `ValidationError` (already in the stub) with `issues: { path, message }[]`. The root path is `[]`.
- `schema.safeParse(input)` never throws. It returns `{ success: true, data }` or `{ success: false, error }`.

## L2 · Arrays, optional, unions, refinements, error paths

- `s.array(item)` validates every element. Paths include the index: `[1, 'name']`. Collect issues from all elements.
- `schema.optional()` also accepts `undefined`. In an object, a **missing** optional key stays missing in the output (no `key: undefined`).
- `s.literal(value)` accepts exactly that value (`===`).
- `s.union([a, b, ...])` tries members in order and returns the first success. If none match, one issue at the union's path: `No union member matched`.
- `schema.refine(check, message = 'Invalid value')` runs `check` only if the schema itself passed. If `check` returns `false`, report `message` at the current path.
- Paths go all the way down through objects and arrays: `['teams', 1, 'members', 1]`.

## L3 · Type inference, defaults, transforms

- `Infer<typeof schema>` gives the output type. Look at `ObjectOutput` in the stub: keys whose schema can produce `undefined` become optional (`key?:`), the rest are required. Try deleting it and writing it again yourself.
- `schema.default(value)`: if the input is `undefined`, return a **copy** of `value` (so callers can't share and mutate one default array). Otherwise run the schema. The output type no longer includes `undefined`, so the key becomes required in `Infer`.
- `schema.transform(fn)`: if the schema passes, return `fn(value)`. The output type becomes `fn`'s return type.
- Chaining works in order: `s.string().transform(trim).refine(len >= 3)` checks the **trimmed** value.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
