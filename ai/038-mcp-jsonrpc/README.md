# 038 · MCP-style JSON-RPC server and client

**Topic:** tool protocols, MCP · **Why it matters:** the Model Context Protocol (MCP), which Claude, ChatGPT, Cursor and VS Code use to talk to tools, is JSON-RPC 2.0 underneath. Knowing the wire format is how you debug a tool server that "just doesn't show up".

Build a small JSON-RPC 2.0 server and client over a transport abstraction, then add MCP's `tools/list` and `tools/call`, then notifications, cancellation and batches. Write your code in `src/index.ts`.

```bash
npm test -- 038
npm run test:solution -- 038
```

`ErrorCodes` and `JsonRpcError` are given in the starter. Every response is a JSON string with `jsonrpc: '2.0'`, the request's `id`, and either `result` or `error: { code, message, data? }` (include `data` only when it was given).

---

## L1 · Requests and responses with ids

```ts
const server = new McpServer();
server.register('add', ([a, b]) => a + b);
await server.handle('{"jsonrpc":"2.0","id":7,"method":"add","params":[2,3]}');
// '{"jsonrpc":"2.0","id":7,"result":5}'

const [clientSide, serverSide] = createPipe();
server.listen(serverSide);
const client = new McpClient(clientSide);
await client.request('add', [1, 2]); // 3
```

- `createPipe()` returns two connected `Transport`s. `a.send(msg)` delivers to the handlers registered with `b.onMessage`, and the other way round. Delivery must be **asynchronous** (use `queueMicrotask`).
- `server.register(method, handler)`. The handler gets `(params, ctx)` and may return a value or a promise. `undefined` is sent as `result: null`.
- `server.handle(raw)` returns the response string:
  - Invalid JSON → `{ id: null, error: { code: -32700, message: 'Parse error' } }`.
  - Not an object, `jsonrpc !== '2.0'`, `method` not a string, or an `id` that isn't a string or number → `-32600`, message `'Invalid Request'`. Use the request's `id` if it's valid, otherwise `null`.
  - Unknown method → `-32601`, message `` `Method not found: ${method}` ``.
  - Handler throws a `JsonRpcError` → its `code`, `message` and `data`. Any other error → `-32603` with the error's message.
- `server.listen(transport)` handles each incoming message and sends the response back, if there is one.
- `new McpClient(transport)`. `request(method, params?)` sends `{ jsonrpc, id, method, params }` with ids `1, 2, 3, ...` and resolves with `result`, or rejects with a `JsonRpcError` built from `error`. Responses can arrive **in any order**: match them by id. Ignore responses for unknown ids.

## L2 · MCP tools

- `server.tool({ name, description, inputSchema, handler })`. Registering the same name twice throws an `Error` containing `already registered`. `inputSchema` is `{ type: 'object', properties?: { [key]: { type: 'string' | 'number' | 'boolean' } }, required?: string[] }`.
- Method `tools/list` → `{ tools: [{ name, description, inputSchema }] }` in registration order.
- Method `tools/call` with params `{ name, arguments? }` (`arguments` defaults to `{}`):
  - `name` missing or not a string, or `arguments` not an object → `-32602`.
  - Unknown tool → `-32602`, message `` `Unknown tool: ${name}` ``.
  - A missing required argument → `-32602`, message `` `Missing required argument: ${key}` ``. An argument whose `typeof` doesn't match its property type → `-32602`, message starting `Invalid type`.
  - The handler returns a string → result `{ content: [{ type: 'text', text }], isError: false }`.
  - The handler throws → result `{ content: [{ type: 'text', text: error.message }], isError: true }`. This is a **successful** JSON-RPC response.
- Client helpers: `listTools()` returns the `tools` array; `callTool(name, args?)` returns the result object.

## L3 · Notifications, cancellation, batches

- **Notifications** are messages without an `id`. The server never responds to them, even if the method is unknown or the handler throws. `server.onNotification(method, fn)` registers a handler. `client.notify(method, params?)` sends one (omit `params` when undefined).
- **Cancellation.** Every request handler gets `ctx.signal`, an `AbortSignal`. When the server receives the notification `notifications/cancelled` with `params: { requestId }`, it aborts that request's signal, and sends **no response** for it, whatever the handler later returns or throws.
- `client.request(method, params, { signal })`: if the signal is already aborted, reject straight away with a `JsonRpcError` with code `-32800` and send nothing. If it aborts later, send `notifications/cancelled` with the request id, reject with code `-32800`, and ignore any later response.
- **Batches.** If `handle` receives an array, process every item and return a JSON array of the responses, leaving out notifications. An item that isn't a valid request gives an `Invalid Request` entry with `id: null`. An empty array returns a single `Invalid Request` error (not an array). If every item was a notification, return `undefined`.
- `client.batch(calls)` sends all calls as one array message. Each call is `{ method, params?, notification? }`. It resolves to one entry per non-notification call, in call order: `{ ok: true, result }` or `{ ok: false, error: JsonRpcError }`. It never rejects because one call failed.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
