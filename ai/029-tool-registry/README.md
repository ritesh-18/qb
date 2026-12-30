# 029 · Tool Registry with JSON Schemas

**Topic:** tool calling (function calling) · **Why it matters:** an agent is only as safe as the layer that runs its tools. The model asks for `delete_file({"path": "/"})`; your registry decides whether the arguments are valid, whether this caller may do it, and how long it may take.

Build the registry an agent uses to describe its tools to the model and run them safely. Write your code in `src/index.ts`. Use no libraries; the clock is injectable and tests use fake timers.

```bash
npm test -- 029
npm run test:solution -- 029
```

See `src/index.ts` for the types: `ToolDefinition`, `ParametersSchema`, `ToolSpec`, `ToolResult`, `AuditEntry`.

---

## L1 · Register tools and list them for the LLM

```ts
const r = new ToolRegistry();
r.register({
  name: 'get_weather',
  description: 'Current weather for a city',
  parameters: { type: 'object', required: ['city'], properties: { city: { type: 'string' } } },
  handler: ({ city }) => ({ city, tempC: 31 }),
});
r.list(); // [{ name, description, parameters }] — what you send to the model
```

- `register(def)`:
  - `name` must match `^[a-zA-Z0-9_-]{1,64}$` (the rule OpenAI and Anthropic use), or throw an `Error` containing `"name"`.
  - A second tool with the same name → `Error` containing `"already registered"`.
  - `parameters.type` must be `'object'`, or throw an `Error` containing `"object"`.
- `list()` returns `{ name, description, parameters }` for each tool, **sorted by name**, without the handler. `parameters` must be a deep copy, so callers can't change the registered schema.
- `has(name)`; `unregister(name)` returns `true` if a tool was removed.

## L2 · Validate arguments; errors become results

`validateArgs(args, schema): string[]` returns every problem, in this order:

1. If `args` isn't a plain object: `['arguments must be an object']` and nothing else.
2. For each name in `required` that is missing (`undefined`): `missing required "<key>"`.
3. For each key of `args` in its own order:
   - not in `properties`: `unknown property "<key>"` if `additionalProperties === false`, otherwise ignore it;
   - wrong type: `"<key>" must be <type>` (`integer` = `Number.isInteger`, `object` excludes arrays and `null`);
   - not in `enum`: `"<key>" must be one of: c, f` (values through `String`, joined with `, `);
   - arrays with `items`: check each item the same way, named `"<key>[i]"`.

`call(name, args, ctx?)` returns a `Promise<ToolResult>` and **never rejects**:

- Unknown tool → `{ ok: false, error: 'Unknown tool: <name>' }`.
- If `args` is a string, `JSON.parse` it (that's how models send arguments). Failure → `'Invalid arguments: not valid JSON'`.
- Validation problems → `'Invalid arguments: '` + problems joined with `'; '`. The handler is **not** called.
- The handler may be sync or async. If it throws or rejects → `'Tool error: <message>'`.
- Success → `{ ok: true, content }`, where `content` is the result if it's a string, `''` for `undefined`, and `JSON.stringify(result)` otherwise.

## L3 · Timeouts, permissions, audit log

- `new ToolRegistry({ now?, defaultTimeoutMs? })`. Defaults: `Date.now`, `10_000`.
- **Order of checks in `call`:** unknown tool → permission → arguments → run.
- **Permissions:** a tool may have `permission: 'fs:write'`. `ctx.permissions` lists what the caller holds. If it's missing: `'Permission denied: <name> requires "<permission>"'`.
- **Timeouts:** each run is limited to `def.timeoutMs ?? defaultTimeoutMs`. On timeout, abort the `AbortSignal` passed to the handler as `ctx.signal` and return `'Timed out after <ms>ms'`. Always clear the timer, so a fast tool leaves no timer behind.
- The handler's second argument is `{ signal, caller }`, where `caller = ctx.caller ?? 'anonymous'`.
- **Audit log:** every `call`, including failures, appends `{ tool, caller, ok, error?, startedAt, durationMs }` using `now()` at the start and the end. `error` is present only when `ok` is false. `auditLog()` returns copies. Don't log the raw arguments (they may contain personal data).

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
