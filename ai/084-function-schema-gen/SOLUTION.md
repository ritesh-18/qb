# 084 · Function Schema Generator: Solution and analysis

## Why interviewers ask this

- **Tool calling is how LLM apps do real work.** Search, booking, database lookups and code execution all go through a tool with a JSON Schema. The schema is part of the prompt: the model reads names, descriptions, enums and the `required` list to decide what to send.
- **It tests "one source of truth" thinking.** Teams that hand-write the schema, the TypeScript type and the validator separately end up with three versions that disagree. Libraries like Zod with `zod-to-json-schema`, Pydantic in Python, and the Vercel AI SDK's `tool()` helper exist to generate all three from one definition. This exercise is that idea, built by hand.
- **Recursion over a small type system** is a clean LLD exercise: a discriminated union, a switch on `type`, and the same function applied to children.

**What they expect from a 2-year AI engineer:** a correct schema with `required` and `additionalProperties: false` (L1–L2), the ability to say why those two matter for model behaviour, and a validator with precise error paths that you can send back to the model to fix its call (L3).

## The key idea

One spec, three outputs, all made by the same kind of recursive walk:

```
          ParamSpec  { city: string, unit?: "c"|"f", loc: { lat: number } }
         /           |                                  \
 JSON Schema     TypeScript type                     validate(value)
 (to the model)  (for your handler)                  (model's arguments → errors with paths)
```

Every function is a `switch (spec.type)` where `array` and `object` call the same function on their children.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Flat tool schema | Strict name check, `required` in key order, `additionalProperties: false`. |
| L2 | Optional, enum, array, object | The same object builder for the root and nested objects. Reject empty or duplicate enums. |
| L3 | TS type and validator | The same recursion again. Errors carry a JSON path so a model or human can fix the exact field. |

### Why `additionalProperties: false`
Models sometimes invent arguments that sound useful ("`include_forecast: true`"). If the schema allows extra keys, your handler quietly ignores them and the user gets an answer that doesn't do what the model said it would. Strict schemas also unlock "strict mode" or structured-output features on some providers, which guarantee the model's output matches the schema.

### Why enums matter so much
`unit: string` lets the model send `"Celsius"`, `"C"`, `"°C"` or `"metric"`. `unit: "c" | "f"` gives it two choices. Enums are one of the cheapest ways to cut tool-call errors.

### Why the validator returns all errors with paths
After a failed call, the usual pattern is to return the errors to the model as the tool result and let it try again. `$.loc.lat: is required` is something a model can fix. `invalid input` is not. Collecting all errors at once avoids several retry rounds.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core pieces:

```ts
function objectSchema(props: Record<string, ParamSpec>, description?: string): JsonSchema {
  const properties: Record<string, JsonSchema> = {};
  const required: string[] = [];
  for (const [key, spec] of Object.entries(props)) {
    properties[key] = toJsonSchema(spec);
    if (!spec.optional) required.push(key);
  }
  return { type: 'object', ...(description ? { description } : {}), properties, required, additionalProperties: false };
}

function tsType(spec: ParamSpec): string {
  switch (spec.type) {
    case 'string': return spec.enum ? spec.enum.map((v) => JSON.stringify(v)).join(' | ') : 'string';
    case 'number': case 'integer': return 'number';
    case 'boolean': return 'boolean';
    case 'array': { const t = tsType(spec.items); return (t.includes(' | ') ? `(${t})` : t) + '[]'; }
    case 'object': /* { a: T; b?: U } */
  }
}
```

The validator is `check(schema, value, path, errors)`. It pushes a message and returns early on a type mismatch, so one wrong value doesn't produce a cascade of confusing child errors.

## Complexity

With `n` = number of nodes in the spec and `m` = number of values in the checked object:

- `toJsonSchema`, `buildTool`, `toTypeScript`: O(n) time and space.
- `validate`: O(m + n) time. Each value is visited once and each schema property once per object. Extra-key detection uses `in` on the properties object, which is O(1).

## Common mistakes

1. Marking every field `required` or none of them. Both make the model worse: either it must invent values or it skips important ones.
2. Leaving out `additionalProperties: false`, so invented fields are silently ignored.
3. Writing `integer` as `number` in the schema. The model then sends `2.5` for a page number.
4. Letting the internal `optional` flag leak into the JSON Schema, which some providers reject as an unknown keyword.
5. `typeof value === 'object'` without excluding `null` and arrays.
6. Writing `"a" | "b"[]` instead of `("a" | "b")[]`. The first means `"a"` or an array of `"b"`.
7. Weak descriptions. The schema is part of the prompt. "The city name, for example 'Pune'. Do not include the country." helps the model more than "city".

## The tests, and what they prove

| Test | Why |
| --- | --- |
| primitives and descriptions | The basic mapping, with no empty `description` keys. |
| full tool output | Exact shape: name, description, properties order, required, strict. |
| empty params | The edge case still produces a valid schema. |
| bad name, bad description, unknown type | Invalid input fails early with clear errors, before the API rejects it. |
| optional removed from required | The required list is computed correctly. |
| enum, empty enum, duplicate enum | Enum support and its validation. |
| nested object and array | Recursion, with each nested object strict and having its own required list. |
| optional flag doesn't leak | Clean schema output. |
| TypeScript output | Exact formatting: JSDoc, `?`, unions, parenthesised arrays, inline objects. |
| empty params, quoted keys, `{}[]` | Formatting edge cases. |
| valid value → `[]` | No false positives. |
| all error kinds with paths, in order | The validator gives precise, ordered, fixable feedback. |
| null, array, NaN | Classic JavaScript type traps. |
| validateExamples | Lets you check the examples in your docs or prompt against the schema. |

## How to test

```bash
cd practice/ai
npm test -- 084
npx vitest 084                  # watch mode
npx vitest run 084 -t "L2"      # one level
npm run test:solution -- 084
```

## Follow-up questions to expect

- **"Would you build this in production?"** Usually not. Use Zod or a similar library and convert its schema to JSON Schema. Building it yourself shows you understand what those libraries produce and why the details matter.
- **"How do you handle unions like `string | number`?"** JSON Schema has `anyOf` and `oneOf`, but support differs between providers and models handle them less reliably. Prefer a tagged object (`{ kind: 'id', value }` or `{ kind: 'name', value }`) or two separate tools.
- **"How many tools can you give a model?"** Every schema costs prompt tokens and adds choices. Past a few dozen, accuracy drops. Group related tools, or retrieve the relevant tools for each request using embeddings of their descriptions.
- **"What happens when the model's arguments fail validation?"** Return the errors as the tool result, flagged as an error, and let the model retry, with a retry limit. Log failures per tool: a tool that fails often needs a better description, an enum or a simpler schema.
- **"How do you version tool schemas?"** Treat them like an API. Adding an optional field is safe. Renaming or making a field required is breaking. Keep old prompts and evaluations in sync, and test with your evaluation set before shipping a schema change.
