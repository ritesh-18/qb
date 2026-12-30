# 027 · LLM JSON Output Repair

**Topic:** structured output, robustness · **Why it matters:** models wrap JSON in prose and code fences, add trailing commas, use single quotes and forget required fields. A parsing layer that recovers what it can, and asks the model to fix the rest, saves a lot of failed requests.

Build the layer that sits between the model's text and your code. Write your code in `src/index.ts`. Use no libraries.

```bash
npm test -- 027
npm run test:solution -- 027
```

---

## L1 · Extract JSON from model text

```ts
parseLlmJson('Sure!\n```json\n{"name": "Asha"}\n```\nAnything else?'); // { name: 'Asha' }
```

`extractJson(text): string | null` collects **candidates** in this order:

1. The body (trimmed) of each fenced code block (three backticks, an optional language tag such as `json`, a newline, the body, three backticks), if the body starts with `{` or `[`.
2. Each balanced `{...}` or `[...]` span in the text, left to right. Brackets inside quoted strings (`"..."` or `'...'`, with backslash escapes) don't count. After a span is found, keep searching **after** it (nested spans are not separate candidates).

Return the first candidate that `JSON.parse` accepts. If none do, return the first candidate (so L2 can try to repair it). If there are no candidates, return `null`.

`parseLlmJson(text)`: extract and `JSON.parse`. No candidate → `Error` whose message contains `"no JSON"`. A candidate that doesn't parse → the `SyntaxError` from `JSON.parse`.

## L2 · Repair common mistakes

`repairJson(text): string` fixes these, and **never changes the inside of a double-quoted string**:

- **Trailing commas** before `}` or `]` (whitespace and newlines may come between).
- **Single-quoted strings** become double-quoted. Inside them, `\'` becomes `'`, and a `"` becomes `\"`.
- **Unquoted keys**: a bare word (`[A-Za-z_$][A-Za-z0-9_$]*`) followed by optional whitespace and `:` becomes a quoted key.
- **Python literals**: bare `True`, `False`, `None` become `true`, `false`, `null`.
- **Comments**: `// ...` to the end of the line and `/* ... */` are removed.

`parseLenient(text)`: extract (L1), try `JSON.parse`, and if that fails, `JSON.parse(repairJson(candidate))`. Throws a `SyntaxError` if there is no candidate or the repaired text still doesn't parse.

## L3 · Validate against a schema and build a repair prompt

```ts
type Schema =
  | { type: 'object'; properties: Record<string, Schema>; required?: string[] }
  | { type: 'array'; items: Schema }
  | { type: 'string' | 'number' | 'integer' | 'boolean' | 'null'; enum?: unknown[] };
type Issue = { path: string; message: string };
```

`validate(value, schema, path = '$'): Issue[]` returns **all** issues:

- Type names are `string`, `number`, `boolean`, `null`, `array`, `object`. `integer` matches only whole numbers. `number` matches any number.
- Wrong type: `expected <schema type>, got <actual type>`, and don't look inside that value. (`2.5` for an integer → `expected integer, got number`.)
- Object: first one `missing required property` issue per missing key, in `required` order, at path `$.key`. Then validate each property that's present, in `properties` order. Extra keys are allowed.
- Array: validate each item at `path[i]`.
- `enum`: `must be one of: "a", "b"` (each value through `JSON.stringify`, joined with `, `).

`buildRepairPrompt(previousOutput, issues, schema, maxEchoChars = 2000)` returns these lines joined with `\n`:

```
<REPAIR_INSTRUCTION>

Problems:
- <path>: <message>        (one line per issue)

Schema:
<JSON.stringify(schema, null, 2)>

Previous response:
<previousOutput>
```

If `previousOutput` is longer than `maxEchoChars`, use its first `maxEchoChars` characters followed by `\n...[truncated]`.

`checkLlmOutput(text, schema)`:
- If `parseLenient` throws: `{ ok: false, issues: [{ path: '$', message: 'invalid JSON: <error message>' }], repairPrompt }`.
- If there are validation issues: `{ ok: false, issues, repairPrompt }`.
- Otherwise `{ ok: true, value }`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
