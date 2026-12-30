# 084 · Function Schema Generator

**Topic:** tool / function calling · **Why it matters:** every tool you give an LLM needs a JSON Schema for its arguments. A wrong or loose schema is the most common reason a model calls a tool with bad arguments.

Write one compact parameter spec and generate three things from it: the JSON Schema the model API expects, a TypeScript type for your handler, and a validator for the model's arguments. Write your code in `src/index.ts`.

```bash
npm test -- 084
npm run test:solution -- 084
```

The output shape follows Anthropic's tool format (`name`, `description`, `input_schema`). OpenAI's format puts the same schema under `parameters`.

---

## L1 · Build a JSON schema from a flat param spec

```ts
buildTool('get_weather', 'Get the weather', {
  city: { type: 'string', description: 'City name' },
  days: { type: 'integer' },
});
// { name: 'get_weather', description: 'Get the weather',
//   input_schema: { type: 'object',
//                   properties: { city: { type: 'string', description: 'City name' }, days: { type: 'integer' } },
//                   required: ['city', 'days'], additionalProperties: false } }
```

- `toJsonSchema(spec)` for `string`, `number`, `integer`, `boolean` returns `{ type }`, plus `description` only when the spec has a non-empty one. An unknown type throws a `TypeError`.
- `buildTool(name, description, params)`:
  - `name` must match `^[a-zA-Z0-9_-]{1,64}$`, otherwise throw an `Error` whose message contains `"name"`.
  - An empty or whitespace-only `description` throws an `Error` whose message contains `"description"`.
  - `input_schema` is an object schema: `properties` in the same key order as `params`, `required` listing the required keys in that order, and `additionalProperties: false`. With no params, `properties` is `{}` and `required` is `[]`.

## L2 · Optional, enums, arrays and nested objects

- `optional: true` removes the key from `required`. The `optional` flag itself never appears in the schema.
- `{ type: 'string', enum: [...] }` → `{ type: 'string', enum: [...] }` (after `description`, if any). An empty enum or duplicate values throw an `Error` whose message contains `"enum"`.
- `{ type: 'array', items }` → `{ type: 'array', items: <schema of items> }`.
- `{ type: 'object', properties }` → an object schema built exactly like the tool's `input_schema` (with its own `required` and `additionalProperties: false`), plus `description` if given.
- Key order in the output objects: `type`, `description`, then `enum` / `items` / `properties`, `required`, `additionalProperties`. (Tests use `toEqual`, so order isn't checked, but it keeps output readable.)

## L3 · TypeScript type string and example validation

`toTypeScript(name, params): string`

- Type name: split `name` on `_`, `-` and spaces, capitalise the first letter of each part, and join: `get_weather` → `GetWeather`.
- No params → `type X = {};`. Otherwise one property per line, indented two spaces and ending with `;`, wrapped in `type X = {` ... `};`, joined with `\n`.
- A top-level param with a description gets a line `  /** description */` just above it.
- `?` after optional keys. `integer` → `number`. An enum → `"a" | "b"`. An array → `T[]`, with parentheses when `T` is a union: `("a" | "b")[]`. A nested object is inline: `{ lat: number; lng?: number }`, and an empty one is `{}`.
- Keys that are not valid identifiers are quoted: `"content-type": string`.

`validate(schema, value): string[]` returns error strings, in this format and order:

- Paths start at `$`. Object keys add `.key`, array items add `[i]`.
- Wrong type: `"<path>: expected <type>"`, then stop checking that value. `null` and arrays are not objects. `number` must be finite. `integer` must pass `Number.isInteger`.
- Enum mismatch: `"<path>: must be one of c, f"`.
- Objects: go through the schema's properties in order. A missing required key → `"<path>.<key>: is required"`. Then, if `additionalProperties` is `false`, each extra key in the value's order → `"<path>.<key>: is not allowed"`.

`validateExamples(tool, examples)` returns `{ index, errors }` for each example that has errors, in order.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
