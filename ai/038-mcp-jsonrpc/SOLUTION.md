# 038 · MCP-style JSON-RPC server and client: Solution and analysis

## Why interviewers ask this

- **MCP is now the standard way to plug tools into AI apps.** Anthropic published it in late 2024, and Claude Desktop, Claude Code, ChatGPT, Cursor and VS Code all speak it. Under the hood, every MCP message is JSON-RPC 2.0 sent over stdio or HTTP. If you've only used an SDK, this question shows whether you understand what's on the wire.
- **It's a classic LLD question in disguise:** request/response correlation by id, error handling with codes, a transport interface, concurrency, and cancellation. The same patterns appear in the Language Server Protocol (LSP), in Ethereum nodes, and in any RPC system.
- **It tests a subtle product rule.** A tool that fails is not a protocol error. The model needs to see "city not found" so it can try something else.

**What they expect from a 2-year AI engineer:** a correct server and client with id matching (L1), MCP's tool methods with validation and the `isError` convention (L2), and clean handling of notifications, cancellation and batches (L3). You should mention that real MCP also has an `initialize` handshake, capability negotiation, resources and prompts.

## The key idea

JSON-RPC has three message shapes, and everything follows from telling them apart:

```
request       { jsonrpc, id, method, params }   → expects exactly one response with the same id
notification  { jsonrpc,     method, params }   → no id, never answered
response      { jsonrpc, id, result | error }   → matched to a pending request by id
```

The client keeps a `Map<id, { resolve, reject }>`. Sending a request adds an entry. A response looks up its id, settles the promise and removes the entry. That's what makes out-of-order responses work, and it's also how cancellation works: remove the entry, and the late response finds nothing to settle.

```
client                         transport                        server
request(add) id=1 ─────────────────────────────────────▶ handler (slow)
request(add) id=2 ─────────────────────────────────────▶ handler (fast)
pending {1, 2}   ◀──────────── {id:2, result} ───────────
pending {1}      ◀──────────── {id:1, result} ───────────
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Request, response, errors, transport | Validate before dispatch; map thrown errors to codes; client correlates by id. |
| L2 | `tools/list`, `tools/call` | Built-in methods on top of L1; argument errors are protocol errors, tool failures are results with `isError: true`. |
| L3 | Notifications, cancel, batch | A notification never answers; one `AbortController` per in-flight request; a batch is just `Promise.all` over items. |

### Protocol error or tool error?
`-32602` means "your request is wrong": unknown tool, missing argument. The client or the model built a bad call. `isError: true` means "the call was fine, the tool failed". The MCP spec says tool errors go in the result so the model can read them and recover, for example by retrying with a different city. If you turn tool failures into JSON-RPC errors, many clients show a generic failure and the model never sees the reason.

### Why the transport is an interface
MCP runs over stdio for local servers (Claude Desktop starts the server as a child process) and over Streamable HTTP for remote ones. Keeping `send` and `onMessage` behind an interface means the server and client logic don't change. The in-memory pipe delivers asynchronously on purpose: a synchronous pipe hides bugs where code assumes a response arrives before `request` returns.

### Cancellation is cooperative
The server can't stop a running function. It can only abort the signal and stop listening. A handler that calls `fetch(url, { signal: ctx.signal })` stops its work. One that ignores the signal keeps running, and its result is dropped. The MCP spec says the same: the receiver should stop work and must not send a response for a cancelled request.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The server's dispatch:

```ts
private async handleOne(msg: unknown): Promise<JsonRpcResponse | undefined> {
  if (!isObject(msg) || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string' || ('id' in msg && !isId(msg.id))) {
    return errorResponse(isObject(msg) && isId(msg.id) ? msg.id : null, -32600, 'Invalid Request');
  }
  if (!('id' in msg)) {                       // notification: run it, never answer
    try { this.notificationHandlers.get(msg.method)?.(msg.params); } catch {}
    return undefined;
  }
  const id = msg.id as JsonRpcId;
  const handler = this.methods.get(msg.method);
  if (!handler) return errorResponse(id, -32601, `Method not found: ${msg.method}`);
  const controller = new AbortController();
  this.inFlight.set(id, controller);
  try {
    const result = await handler(msg.params, { signal: controller.signal, requestId: id });
    if (controller.signal.aborted) return undefined;
    return { jsonrpc: '2.0', id, result: result === undefined ? null : result };
  } catch (err) {
    if (controller.signal.aborted) return undefined;
    if (err instanceof JsonRpcError) return errorResponse(id, err.code, err.message, err.data);
    return errorResponse(id, -32603, err instanceof Error ? err.message : String(err));
  } finally {
    this.inFlight.delete(id);
  }
}
```

The client's cancellation:

```ts
const onAbort = () => {
  if (!this.pending.delete(id)) return;        // already answered: nothing to cancel
  this.notify('notifications/cancelled', { requestId: id });
  reject(new JsonRpcError(ErrorCodes.RequestCancelled, 'Request cancelled'));
};
```

## Complexity

- **handle:** O(size of the message) to parse, O(1) to dispatch. A batch of b items runs its handlers concurrently.
- **Client matching:** O(1) per response with a `Map`.
- **Space:** O(number of in-flight requests) on both sides. A client that never gets responses leaks entries, so production clients add a timeout per request.

## Common mistakes

1. Responding to notifications, even with an error. The other side doesn't expect it and may treat it as a protocol violation.
2. Turning tool failures into JSON-RPC errors, so the model never sees why the tool failed.
3. Matching responses by order instead of by id. It works in tests with one request and breaks under concurrency.
4. Returning `result: undefined`. `JSON.stringify` drops the key, so the response has neither `result` nor `error` and is invalid.
5. Sending a response after a cancellation, or rejecting the client promise twice when a late response arrives.
6. Treating an empty batch `[]` as "no responses" instead of an `Invalid Request` error, as the spec requires.
7. Letting one failing item reject the whole batch on the client.
8. Writing logs to stdout in a stdio MCP server. Stdout is the transport, so a stray `console.log` corrupts the stream. Log to stderr.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| same id, string ids | Responses carry the request id, whatever its type. |
| undefined → null | The response is always valid JSON-RPC. |
| standard error codes | -32700, -32600 and -32601 in the right situations, with the id kept when it's valid. |
| JsonRpcError vs other errors | Custom codes pass through; unknown errors become -32603. |
| out-of-order over a transport | The client correlates by id, and the pipe is asynchronous. |
| tools/list | The handler isn't leaked, and order is kept. |
| tools/call success and failure | The `isError` convention. |
| -32602 cases | Unknown tool, missing and mistyped arguments are protocol errors. |
| duplicate tool | Registration is validated. |
| notifications | No response even for unknown methods. |
| client.notify | No `id` on the wire. |
| server cancellation | The signal aborts and the response is suppressed. |
| client cancellation | Rejects with -32800, sends the cancel, and handles an already-aborted signal. |
| server batch | Mixed valid, notification and invalid items; empty and all-notification batches. |
| client.batch | Settled results in order, with notifications left out. |

## How to test

```bash
cd practice/ai
npm test -- 038
npx vitest 038                  # watch mode
npx vitest run 038 -t "L2"      # one level
npm run test:solution -- 038
```

## Follow-up questions to expect

- **"What happens before tools/list in real MCP?"** An `initialize` request where client and server exchange protocol versions and capabilities (tools, resources, prompts, sampling), followed by an `notifications/initialized` notification. Only then do normal requests start.
- **"How would you run this over HTTP?"** MCP's Streamable HTTP transport: the client POSTs JSON-RPC messages to one endpoint, and the server answers with JSON or with a Server-Sent Events stream when it wants to send progress notifications. Sessions use an `Mcp-Session-Id` header.
- **"How do you validate tool arguments properly?"** Use a real JSON Schema validator such as Ajv, or define tools with Zod and generate the schema from it, as the official TypeScript SDK does. Hand-rolled checks miss nested objects, enums and formats.
- **"What are the security risks of an MCP server?"** Tools run with your permissions, so a prompt injection in a web page or email can make the model call a tool with harmful arguments. Use least privilege, ask the user to confirm destructive tools, validate inputs on the server, and never trust tool descriptions from third-party servers blindly.
- **"How do you report progress on a long tool call?"** The client sends a `progressToken` in the request's `_meta`, and the server sends `notifications/progress` messages with that token. Notifications fit because progress needs no reply.
