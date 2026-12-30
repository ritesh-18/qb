# 029 · Tool Registry with JSON Schemas: Solution and analysis

## Why interviewers ask this

- **Tool calling is how LLMs act.** OpenAI function calling, Anthropic tool use, Gemini function calling and the Model Context Protocol (MCP) all work the same way: you describe each tool with a name, a description and a JSON Schema for its arguments; the model replies with a tool name and a JSON string of arguments; your code runs it and sends back the result. The registry is the piece in the middle, and every agent framework (LangChain, LlamaIndex, the OpenAI Agents SDK, MCP servers) has one.
- **It's where safety lives.** The model can ask for anything. Validation, permissions and timeouts are the controls between a confused or manipulated model (prompt injection) and your real systems.
- **It's a clean LLD exercise:** a map of definitions, a pipeline of checks with a defined order, an error model that never throws, and a resource limit with cleanup.

**What they expect from a 2-year AI engineer:** a registry that produces correct tool specs (L1), validation before execution with errors returned *to the model* instead of thrown (L2), and timeouts with real cancellation, permission checks and an audit trail (L3). You should be able to explain why each error is a result, and why the order of checks matters.

## The key idea

`call` is a pipeline where every step can end the call with a result the model can read:

```
call(name, args, ctx)
  ├─ tool exists?           no → "Unknown tool: x"
  ├─ caller has permission? no → "Permission denied: ..."
  ├─ args parse as JSON?    no → "Invalid arguments: not valid JSON"
  ├─ args match schema?     no → "Invalid arguments: missing required "city"; ..."
  ├─ run handler with timeout + AbortSignal
  │     throws → "Tool error: ..."      too slow → "Timed out after 500ms" (signal aborted)
  └─ ok → content string
  (always) → audit entry
```

**Errors are results, not exceptions.** When the model calls a tool wrongly, the best recovery is to tell the model, which usually fixes its arguments on the next turn. If `call` threw, the agent loop (question 030) would crash on the model's first typo.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Register, list | Validate names and schema type up front; `list` sorted and deep-copied, without handlers. |
| L2 | Validate, call | Collect all argument problems; never call the handler with bad input; every failure is a `ToolResult`. |
| L3 | Permissions, timeouts, audit | Permission check first; `Promise.race` with a timer that aborts a signal and is always cleared; one audit entry per call. |

**Why sort `list()`.** The tool list is part of the prompt. If its order depends on registration order, two servers that register in different orders send different prompts. That breaks prompt caching (providers cache identical prompt prefixes) and makes behaviour harder to reproduce.

**Why deep-copy the schema.** `list()` output is handed to other code (an SDK call, a logger). If someone mutates it, the registered schema would change for every later call. Copies keep the registry the single source of truth.

**Why check permissions before arguments.** An unauthorised caller should learn nothing about the tool's argument rules, and you shouldn't spend effort parsing their input. The test sends invalid JSON to a forbidden tool and expects "Permission denied", which proves the order.

**Why a timeout needs an `AbortSignal`.** `Promise.race` only stops *waiting*. The handler keeps running: the HTTP request is still in flight, the database query still holds a connection. Passing a signal lets well-behaved handlers stop real work (`fetch(url, { signal })`). And clearing the timer when the handler finishes prevents thousands of leftover timers under load. The test checks `vi.getTimerCount()` for this.

**Why not log arguments.** Tool arguments often contain personal data (emails, addresses, document contents). The audit log records who called what, when, for how long and with what outcome. If you need arguments for debugging, store them separately with redaction and a short retention period.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The execution pipeline:

```ts
private async execute(name: string, rawArgs: unknown, caller: string, permissions: string[]): Promise<ToolResult> {
  const tool = this.tools.get(name);
  if (!tool) return { ok: false, error: `Unknown tool: ${name}` };
  if (tool.permission && !permissions.includes(tool.permission))
    return { ok: false, error: `Permission denied: ${name} requires "${tool.permission}"` };

  let args = rawArgs;
  if (typeof rawArgs === 'string') {
    try { args = JSON.parse(rawArgs); } catch { return { ok: false, error: 'Invalid arguments: not valid JSON' }; }
  }
  const problems = validateArgs(args, tool.parameters);
  if (problems.length) return { ok: false, error: `Invalid arguments: ${problems.join('; ')}` };

  const timeoutMs = tool.timeoutMs ?? this.defaultTimeoutMs;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new TimeoutError()); }, timeoutMs);
  });
  try {
    const run = Promise.resolve().then(() => tool.handler(args as Record<string, unknown>, { signal: controller.signal, caller }));
    return { ok: true, content: toContent(await Promise.race([run, timeout])) };
  } catch (e) {
    if (e instanceof TimeoutError) return { ok: false, error: `Timed out after ${timeoutMs}ms` };
    return { ok: false, error: `Tool error: ${e instanceof Error ? e.message : String(e)}` };
  } finally {
    clearTimeout(timer);
  }
}
```

`Promise.resolve().then(() => handler(...))` turns a synchronous `throw` inside the handler into a rejected promise, so sync and async handlers are handled by the same `catch`. `call` wraps `execute` and writes the audit entry with `now()` before and after.

## Complexity

- **register / has / unregister:** O(1).
- **list:** O(t log t) for `t` tools, plus copying their schemas. Cache it if tools rarely change.
- **validateArgs:** O(size of the arguments).
- **call:** O(arguments) plus the handler. One timer per call, always cleared.
- **Audit log:** O(1) per call, but it grows forever here. In production, send entries to a log pipeline instead of keeping them in memory.

## Common mistakes

1. Letting `call` throw, so one bad tool call crashes the whole agent run.
2. Running the handler before validating, or validating only "is it valid JSON".
3. Timeouts with `Promise.race` but no `AbortSignal`, so slow work keeps running and piles up.
4. Never clearing the timer, which leaks timers and keeps Node processes alive.
5. Error messages that are useless to the model (`"Error"`, `"400"`). The model needs to know which argument was wrong.
6. Returning raw stack traces or internal details to the model. They leak information and can end up shown to users.
7. Trusting the model to respect permissions described in the prompt. Enforce them in code.
8. Unstable tool ordering, which breaks prompt caching.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| list without handlers, sorted | The exact spec sent to the model, in a stable order. |
| list returns copies | The registered schema can't be changed from outside. |
| bad names, duplicates, non-object schema | Registration-time validation. |
| has / unregister | Basic lifecycle. |
| JSON string args, stringified result, plain string | The model's real argument format and the content rules. |
| validateArgs lists every problem | Required, type, enum, array item, unknown property, in order. |
| invalid arguments never reach the handler | Validation really guards execution. |
| unknown tool, handler throws | Errors are results. |
| async handler, undefined result | Both handler styles and the empty-content rule. |
| timeout aborts the signal at exactly 500 ms | Real cancellation and the exact boundary. |
| per-tool timeout, no leftover timers | Override and cleanup. |
| permission checked before arguments | Order of checks. |
| caller passed, audit entries with timing | Audit content, including failed calls. |
| auditLog returns copies | No outside mutation. |

## How to test

```bash
cd practice/ai
npm test -- 029
npx vitest 029                  # watch mode
npx vitest run 029 -t "L3"      # one level
npm run test:solution -- 029
```

## Follow-up questions to expect

- **"How does this map to MCP?"** An MCP server exposes `tools/list` (your `list()`) and `tools/call` (your `call()`), and returns errors inside the result with `isError: true`, just like `ok: false` here. The same registry can sit behind an MCP server or behind direct API tool calling.
- **"How do you stop prompt injection from making the agent do damage?"** Least privilege: give each agent only the tools and permissions it needs. Require human confirmation for destructive tools. Treat tool *outputs* (web pages, emails) as untrusted data that may contain instructions. Validate and scope arguments (for example, file paths must stay inside a workspace).
- **"What about tools with side effects that might be retried?"** Make them idempotent: accept an idempotency key (such as the tool call id) and return the earlier result if the same key arrives again, so a retried `send_email` doesn't send twice.
- **"Large tool results?"** Truncate or summarize before returning to the model, and say that you did (`"...truncated, 340 more rows"`). Huge results waste tokens and can push the instructions out of the context window.
- **"How many tools can you give a model?"** Accuracy drops as the list grows, and every tool costs prompt tokens. With dozens of tools, select a relevant subset per request (by embedding similarity or by a routing step) before calling the model.
