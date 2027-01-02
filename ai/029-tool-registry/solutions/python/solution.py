# Approach
# L1: a dict of tool definitions keyed by name, validated on register; list() returns
#     name-sorted specs with deep-copied schemas and no handler.
# L2: validate_args walks required keys, then the given keys in order (type, enum, array items).
#     call() turns every failure (unknown tool, bad JSON, bad args, handler error) into a result.
# L3: call() checks permission before arguments, runs the handler (sync or async) under
#     asyncio.wait_for with the tool's timeout, aborts the signal on timeout, and appends an
#     audit entry (no raw arguments) for every call.
import asyncio
import copy
import inspect
import json
import time

_NAME_RE = re.compile(r"[a-zA-Z0-9_-]{1,64}")


class AbortSignal:
    """A tiny stand-in for the web AbortSignal handed to tool handlers."""

    def __init__(self):
        self.aborted = False


def _type_name(v: Any) -> str:
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "boolean"
    if isinstance(v, (int, float)):
        return "number"
    if isinstance(v, str):
        return "string"
    if isinstance(v, list):
        return "array"
    return "object"


def _type_ok(v: Any, t: str) -> bool:
    name = _type_name(v)
    if t == "integer":
        return name == "number" and math.isfinite(v) and float(v).is_integer()
    if t == "number":
        return name == "number" and math.isfinite(v)
    return name == t


def _js_str(v: Any) -> str:
    if isinstance(v, bool):
        return "true" if v else "false"
    if v is None:
        return "null"
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v)


def _check_value(v: Any, schema: dict, name: str, problems: List[str]) -> None:
    if not _type_ok(v, schema["type"]):
        problems.append(f'"{name}" must be {schema["type"]}')
        return
    enum = schema.get("enum")
    if enum is not None and not any(_type_name(e) == _type_name(v) and e == v for e in enum):
        problems.append(f'"{name}" must be one of: ' + ", ".join(_js_str(e) for e in enum))
    if schema["type"] == "array" and schema.get("items"):
        for i, item in enumerate(v):
            _check_value(item, schema["items"], f"{name}[{i}]", problems)


def validate_args(args: Any, schema: dict) -> List[str]:
    if not isinstance(args, dict):
        return ["arguments must be an object"]
    problems = [f'missing required "{k}"' for k in schema.get("required") or [] if args.get(k) is None and k not in args]
    properties = schema.get("properties") or {}
    for key, value in args.items():
        prop = properties.get(key)
        if prop is None:
            if schema.get("additionalProperties") is False:
                problems.append(f'unknown property "{key}"')
            continue
        _check_value(value, prop, key, problems)
    return problems


def _to_content(result: Any) -> str:
    if result is None:
        return ""
    if isinstance(result, str):
        return result
    return json.dumps(result, ensure_ascii=False, separators=(",", ":"))


class ToolRegistry:
    def __init__(self, opts: dict = None):
        opts = opts or {}
        self._now = opts.get("now") or (lambda: int(time.time() * 1000))
        timeout = opts.get("defaultTimeoutMs")
        self._default_timeout_ms = 10_000 if timeout is None else timeout
        self._tools: Dict[str, dict] = {}
        self._audit: List[dict] = []

    # ---------- L1 ----------

    def register(self, tool: dict) -> None:
        name = tool.get("name")
        if not isinstance(name, str) or not _NAME_RE.fullmatch(name):
            raise Exception(f'invalid tool name: "{name}"')
        if name in self._tools:
            raise Exception(f'tool "{name}" is already registered')
        if (tool.get("parameters") or {}).get("type") != "object":
            raise Exception("parameters must be a JSON schema of type object")
        self._tools[name] = tool

    def unregister(self, name: str) -> bool:
        return self._tools.pop(name, None) is not None

    def has(self, name: str) -> bool:
        return name in self._tools

    def list(self) -> List[dict]:
        return [
            {"name": t["name"], "description": t["description"], "parameters": copy.deepcopy(t["parameters"])}
            for _, t in sorted(self._tools.items())
        ]

    # ---------- L2 + L3 ----------

    async def call(self, name: str, args: Any, ctx: dict = None) -> dict:
        ctx = ctx or {}
        started_at = self._now()
        caller = ctx.get("caller") or "anonymous"
        result = await self._execute(name, args, caller, ctx.get("permissions") or [])
        entry = {"tool": name, "caller": caller, "ok": result["ok"], "startedAt": started_at,
                 "durationMs": self._now() - started_at}
        if not result["ok"]:
            entry["error"] = result["error"]
        self._audit.append(entry)
        return result

    def audit_log(self) -> List[dict]:
        return [dict(e) for e in self._audit]

    async def _execute(self, name: str, raw_args: Any, caller: str, permissions: List[str]) -> dict:
        tool = self._tools.get(name)
        if tool is None:
            return {"ok": False, "error": f"Unknown tool: {name}"}
        permission = tool.get("permission")
        if permission and permission not in permissions:
            return {"ok": False, "error": f'Permission denied: {name} requires "{permission}"'}

        args = raw_args
        if isinstance(raw_args, str):
            try:
                args = json.loads(raw_args)
            except ValueError:
                return {"ok": False, "error": "Invalid arguments: not valid JSON"}
        problems = validate_args(args, tool["parameters"])
        if problems:
            return {"ok": False, "error": "Invalid arguments: " + "; ".join(problems)}

        timeout_ms = tool.get("timeoutMs")
        timeout_ms = self._default_timeout_ms if timeout_ms is None else timeout_ms
        signal = AbortSignal()

        async def run() -> Any:
            value = tool["handler"](args, {"signal": signal, "caller": caller})
            return await value if inspect.isawaitable(value) else value  # handlers may be sync or async

        try:
            value = await asyncio.wait_for(run(), timeout_ms / 1000)
        except asyncio.TimeoutError:
            signal.aborted = True
            return {"ok": False, "error": f"Timed out after {_js_str(timeout_ms)}ms"}
        except Exception as e:
            return {"ok": False, "error": f"Tool error: {getattr(e, 'message', None) or e}"}
        return {"ok": True, "content": _to_content(value)}
