# Approach
# L1: create_pipe() gives two in-memory transports whose send() delivers on the next
#     event-loop turn (loop.call_soon), like a socket. McpServer.handle parses one message,
#     validates the JSON-RPC envelope and maps failures to the standard error codes.
#     McpClient numbers requests 1, 2, 3, ... and resolves a Future per id, so responses
#     may arrive in any order.
# L2: tools/list and tools/call are built-in methods over a registry of tool definitions;
#     arguments are checked against the tiny schema, and a throwing tool becomes a
#     successful result with isError: True.
# L3: messages without an id are notifications (never answered). Each request gets a
#     cancellable signal; notifications/cancelled aborts it and suppresses the response.
#     A batch is a list of messages answered with a list of responses.
import asyncio
import inspect
import json

ErrorCodes = {
    'ParseError': -32700,
    'InvalidRequest': -32600,
    'MethodNotFound': -32601,
    'InvalidParams': -32602,
    'InternalError': -32603,
    'RequestCancelled': -32800,
}


async def _value(x: Any) -> Any:
    return await x if inspect.isawaitable(x) else x


def _dumps(obj: Any) -> str:
    return json.dumps(obj, separators=(',', ':'), ensure_ascii=False)


def _is_object(v: Any) -> bool:
    return isinstance(v, dict)


def _is_id(v: Any) -> bool:
    return (isinstance(v, (int, float)) and not isinstance(v, bool)) or isinstance(v, str)


def _error_response(rid: Any, code: int, message: str, data: Any = None) -> dict:
    err = {'code': code, 'message': message}
    if data is not None:
        err['data'] = data
    return {'jsonrpc': '2.0', 'id': rid, 'error': err}


def _js_type(v: Any) -> str:
    """The JavaScript `typeof` of a JSON value."""
    if isinstance(v, bool):
        return 'boolean'
    if isinstance(v, (int, float)):
        return 'number'
    if isinstance(v, str):
        return 'string'
    return 'object'


def _call(obj: Any, name: str, *args: Any) -> Any:
    """Call a method on an object or on a dict of functions (a transport may be either)."""
    fn = obj[name] if isinstance(obj, dict) else getattr(obj, name)
    return fn(*args)


class Signal:
    """A minimal AbortSignal: `aborted` plus listeners run on abort."""

    def __init__(self):
        self.aborted = False
        self._listeners: List[Callable[[], None]] = []

    def add_event_listener(self, _event: str, fn: Callable[[], None]) -> None:
        self._listeners.append(fn)

    addEventListener = add_event_listener

    def abort(self) -> None:
        if not self.aborted:
            self.aborted = True
            for fn in self._listeners:
                fn()


class Transport:
    def __init__(self):
        self._peer: Optional['Transport'] = None
        self._handlers: List[Callable[[str], Any]] = []

    def send(self, message: str) -> None:
        peer = self._peer

        def deliver():
            for h in list(peer._handlers):
                r = h(message)
                if inspect.isawaitable(r):
                    asyncio.ensure_future(r)

        asyncio.get_event_loop().call_soon(deliver)  # asynchronous, like a real socket

    def on_message(self, handler: Callable[[str], Any]) -> None:
        self._handlers.append(handler)

    onMessage = on_message


def create_pipe() -> List['Transport']:
    a, b = Transport(), Transport()
    a._peer, b._peer = b, a
    return [a, b]


class McpServer:
    def __init__(self):
        self._methods: Dict[str, Callable] = {
            'tools/list': lambda params, ctx: {
                'tools': [{k: t[k] for k in ('name', 'description', 'inputSchema')} for t in self._tools.values()]
            },
            'tools/call': lambda params, ctx: self._call_tool(params, ctx),
        }
        self._notification_handlers: Dict[str, Callable] = {'notifications/cancelled': self._on_cancelled}
        self._tools: Dict[str, dict] = {}
        self._in_flight: Dict[Any, Signal] = {}

    def register(self, method: str, handler: Callable[[Any, dict], Any]) -> None:
        self._methods[method] = handler

    def tool(self, defn: dict) -> None:
        if defn['name'] in self._tools:
            raise Exception(f"Tool already registered: {defn['name']}")
        self._tools[defn['name']] = defn

    def on_notification(self, method: str, fn: Callable[[Any], None]) -> None:
        self._notification_handlers[method] = fn

    def listen(self, transport: 'Transport') -> None:
        async def on_message(raw: str) -> None:
            out = await self.handle(raw)
            if out is not None:
                _call(transport, 'send', out)

        _call(transport, 'onMessage', on_message)

    async def handle(self, raw: str) -> Optional[str]:
        try:
            msg = json.loads(raw)
        except ValueError:
            return _dumps(_error_response(None, ErrorCodes['ParseError'], 'Parse error'))
        if isinstance(msg, list):
            if not msg:
                return _dumps(_error_response(None, ErrorCodes['InvalidRequest'], 'Invalid Request'))
            all_out = await asyncio.gather(*(self._handle_one(m) for m in msg))
            responses = [r for r in all_out if r is not None]
            return _dumps(responses) if responses else None
        res = await self._handle_one(msg)
        return None if res is None else _dumps(res)

    def _on_cancelled(self, params: Any) -> None:
        if _is_object(params) and _is_id(params.get('requestId')):
            sig = self._in_flight.get(params['requestId'])
            if sig:
                sig.abort()

    async def _handle_one(self, msg: Any) -> Optional[dict]:
        if (not _is_object(msg) or msg.get('jsonrpc') != '2.0' or not isinstance(msg.get('method'), str)
                or ('id' in msg and not _is_id(msg['id']))):
            rid = msg['id'] if _is_object(msg) and _is_id(msg.get('id')) else None
            return _error_response(rid, ErrorCodes['InvalidRequest'], 'Invalid Request')
        method, params = msg['method'], msg.get('params')

        if 'id' not in msg:  # a notification: run it, never answer, never raise
            fn = self._notification_handlers.get(method)
            try:
                if fn:
                    fn(params)
            except Exception:
                pass
            return None

        rid = msg['id']
        handler = self._methods.get(method)
        if handler is None:
            return _error_response(rid, ErrorCodes['MethodNotFound'], f'Method not found: {method}')
        signal = Signal()
        self._in_flight[rid] = signal
        try:
            result = await _value(handler(params, {'signal': signal, 'requestId': rid}))
            if signal.aborted:
                return None  # the client has stopped listening
            return {'jsonrpc': '2.0', 'id': rid, 'result': result}
        except Exception as err:
            if signal.aborted:
                return None
            code = getattr(err, 'code', None)
            if isinstance(code, int):
                return _error_response(rid, code, str(err), getattr(err, 'data', None))
            return _error_response(rid, ErrorCodes['InternalError'], str(err))
        finally:
            self._in_flight.pop(rid, None)

    async def _call_tool(self, params: Any, ctx: dict) -> dict:
        if not _is_object(params) or not isinstance(params.get('name'), str):
            raise JsonRpcError(ErrorCodes['InvalidParams'], 'tools/call needs a string "name"')
        tool = self._tools.get(params['name'])
        if tool is None:
            raise JsonRpcError(ErrorCodes['InvalidParams'], f"Unknown tool: {params['name']}")
        args = params.get('arguments')
        args = {} if args is None else args
        if not _is_object(args):
            raise JsonRpcError(ErrorCodes['InvalidParams'], '"arguments" must be an object')
        schema = tool['inputSchema']
        for key in schema.get('required') or []:
            if key not in args:
                raise JsonRpcError(ErrorCodes['InvalidParams'], f'Missing required argument: {key}')
        for key, spec in (schema.get('properties') or {}).items():
            if key in args and _js_type(args[key]) != spec['type']:
                raise JsonRpcError(ErrorCodes['InvalidParams'], f"Invalid type for {key}: expected {spec['type']}")
        try:  # tool failures are results the model should see, not protocol errors
            text = await _value(tool['handler'](args, ctx))
            return {'content': [{'type': 'text', 'text': text}], 'isError': False}
        except Exception as err:
            return {'content': [{'type': 'text', 'text': str(err)}], 'isError': True}


class McpClient:
    def __init__(self, transport: 'Transport'):
        self._transport = transport
        self._next_id = 1
        self._pending: Dict[Any, asyncio.Future] = {}
        _call(transport, 'onMessage', self._on_message)

    def _message(self, rid: Any, method: str, params: Any) -> dict:
        m: Dict[str, Any] = {'jsonrpc': '2.0'}
        if rid is not None:
            m['id'] = rid
        m['method'] = method
        if params is not None:
            m['params'] = params
        return m

    async def request(self, method: str, params: Any = None, opts: dict = None) -> Any:
        signal = (opts or {}).get('signal')
        if signal is not None and signal.aborted:
            raise JsonRpcError(ErrorCodes['RequestCancelled'], 'Request cancelled')
        rid = self._next_id
        self._next_id += 1
        fut = asyncio.get_event_loop().create_future()
        self._pending[rid] = fut

        def on_abort():
            if self._pending.pop(rid, None) is not None:
                self.notify('notifications/cancelled', {'requestId': rid})
                fut.set_exception(JsonRpcError(ErrorCodes['RequestCancelled'], 'Request cancelled'))

        if signal is not None:
            signal.add_event_listener('abort', on_abort)
        _call(self._transport, 'send', _dumps(self._message(rid, method, params)))
        ok, value = await fut
        if not ok:
            raise value
        return value

    def notify(self, method: str, params: Any = None) -> None:
        _call(self._transport, 'send', _dumps(self._message(None, method, params)))

    async def list_tools(self) -> List[dict]:
        return (await self.request('tools/list'))['tools']

    async def call_tool(self, name: str, args: Dict[str, Any] = None) -> dict:
        return await self.request('tools/call', {'name': name, 'arguments': args or {}})

    async def batch(self, calls: List[dict]) -> List[Any]:
        messages, futures = [], []
        loop = asyncio.get_event_loop()
        for c in calls:
            if c.get('notification'):
                messages.append(self._message(None, c['method'], c.get('params')))
                continue
            rid = self._next_id
            self._next_id += 1
            messages.append(self._message(rid, c['method'], c.get('params')))
            fut = loop.create_future()
            self._pending[rid] = fut
            futures.append(fut)
        if messages:
            _call(self._transport, 'send', _dumps(messages))
        out = []
        for fut in futures:
            ok, value = await fut
            out.append({'ok': True, 'result': value} if ok else {'ok': False, 'error': value})
        return out

    def _on_message(self, raw: str) -> None:
        try:
            msg = json.loads(raw)
        except ValueError:
            return
        for r in msg if isinstance(msg, list) else [msg]:
            if not _is_object(r) or not _is_id(r.get('id')):
                continue
            fut = self._pending.pop(r['id'], None)
            if fut is None or fut.done():
                continue  # unknown or cancelled id: ignore
            if _is_object(r.get('error')):
                e = r['error']
                fut.set_result((False, JsonRpcError(e['code'], e['message'], e.get('data'))))
            else:
                fut.set_result((True, r.get('result')))
