// Write your solution here. Keep exported names and signatures.
// Given: the standard JSON-RPC error codes, plus the one MCP uses for cancellation.
export const ErrorCodes = {
    ParseError: -32700,
    InvalidRequest: -32600,
    MethodNotFound: -32601,
    InvalidParams: -32602,
    InternalError: -32603,
    RequestCancelled: -32800,
};
// Given: throw this from a handler to send a specific error code.
export class JsonRpcError extends Error {
    code;
    data;
    constructor(code, message, data) {
        super(message);
        this.code = code;
        this.data = data;
        this.name = 'JsonRpcError';
    }
}
// L1: two connected in-memory transports with asynchronous delivery.
export function createPipe() {
    throw new Error('TODO');
}
export class McpServer {
    constructor() {
        throw new Error('TODO: implement McpServer');
    }
    // L1
    register(method, handler) {
        throw new Error('TODO');
    }
    async handle(raw) {
        throw new Error('TODO');
    }
    listen(transport) {
        throw new Error('TODO');
    }
    // L2
    tool(def) {
        throw new Error('TODO');
    }
    // L3
    onNotification(method, fn) {
        throw new Error('TODO');
    }
}
export class McpClient {
    constructor(transport) {
        throw new Error('TODO: implement McpClient');
    }
    // L1 (L3 adds opts.signal)
    request(method, params, opts = {}) {
        throw new Error('TODO');
    }
    // L2
    async listTools() {
        throw new Error('TODO');
    }
    async callTool(name, args = {}) {
        throw new Error('TODO');
    }
    // L3
    notify(method, params) {
        throw new Error('TODO');
    }
    batch(calls) {
        throw new Error('TODO');
    }
}
