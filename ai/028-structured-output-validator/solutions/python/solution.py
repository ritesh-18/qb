# Approach
# L1: one recursive walk over value + schema that collects errors depth-first: nullable check,
#     type check (stop on mismatch), then the type's constraints; objects go through
#     `properties` in schema order, then report unknown keys.
# L2: the same walk builds a fresh output value, filling deep-copied defaults and (optionally)
#     applying a few explicit, safe coercions before the type check.
# L3: an attempt loop: ask the LLM, json-parse, validate; on failure append the reply and a
#     feedback message listing the errors to a private copy of the history and try again.
import copy
import json

FEEDBACK_HEADER = "Your reply did not match the required JSON schema. Problems:"
FEEDBACK_FOOTER = "Reply again with only the corrected JSON."

_NUMERIC = re.compile(r"-?\d+(\.\d+)?")


def _js_str(v: Any) -> str:
    """String(v) as JavaScript would print it."""
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v)


def format_path(path: List[Union[str, int]]) -> str:
    return "$" + "".join(f"[{p}]" if isinstance(p, int) and not isinstance(p, bool) else f".{p}" for p in path)


def format_errors(errors: List[dict]) -> str:
    return "\n".join(f"- {format_path(e['path'])}: {e['message']}" for e in errors)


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


def _matches_type(v: Any, t: str) -> bool:
    name = _type_name(v)
    if t == "integer":
        return name == "number" and math.isfinite(v) and float(v).is_integer()
    if t == "number":
        return name == "number" and math.isfinite(v)
    return name == t


def _coerce(v: Any, t: str) -> Any:
    """Safe, explicit coercions only; anything else is returned unchanged."""
    if isinstance(v, str) and t in ("number", "integer"):
        s = v.strip()
        if _NUMERIC.fullmatch(s):
            return float(s) if "." in s else int(s)
    if isinstance(v, str) and t == "boolean" and v in ("true", "false"):
        return v == "true"
    if t == "string" and _type_name(v) in ("number", "boolean"):
        return _js_str(v)
    return v


def _walk(value: Any, schema: dict, path: list, coerce: bool, defaults: bool, errors: List[dict]) -> Any:
    if value is None and schema.get("nullable"):
        return None
    t = schema["type"]
    v = _coerce(value, t) if coerce else value
    if not _matches_type(v, t):
        errors.append({"path": path, "code": "type", "message": f"expected {t}, got {_type_name(value)}"})
        return value

    def err(code: str, message: str) -> None:
        errors.append({"path": path, "code": code, "message": message})

    if t == "string":
        if schema.get("minLength") is not None and len(v) < schema["minLength"]:
            err("too_short", f"must have at least {_js_str(schema['minLength'])} characters")
        if schema.get("maxLength") is not None and len(v) > schema["maxLength"]:
            err("too_long", f"must have at most {_js_str(schema['maxLength'])} characters")
        if schema.get("pattern") is not None and not re.search(schema["pattern"], v):
            err("pattern", f"must match {schema['pattern']}")
        if schema.get("enum") is not None and v not in schema["enum"]:
            err("enum", "must be one of: " + ", ".join(_js_str(e) for e in schema["enum"]))
        return v
    if t in ("number", "integer"):
        if schema.get("minimum") is not None and v < schema["minimum"]:
            err("too_small", f"must be >= {_js_str(schema['minimum'])}")
        if schema.get("maximum") is not None and v > schema["maximum"]:
            err("too_big", f"must be <= {_js_str(schema['maximum'])}")
        if schema.get("enum") is not None and v not in schema["enum"]:
            err("enum", "must be one of: " + ", ".join(_js_str(e) for e in schema["enum"]))
        return v
    if t == "boolean":
        return v
    if t == "array":
        if schema.get("minItems") is not None and len(v) < schema["minItems"]:
            err("too_short", f"must have at least {_js_str(schema['minItems'])} items")
        if schema.get("maxItems") is not None and len(v) > schema["maxItems"]:
            err("too_long", f"must have at most {_js_str(schema['maxItems'])} items")
        return [_walk(item, schema["items"], path + [i], coerce, defaults, errors) for i, item in enumerate(v)]

    # object
    props: Dict[str, dict] = schema["properties"]
    required = set(schema.get("required") or [])
    out: Dict[str, Any] = {}
    for key, sub in props.items():
        present = key in v
        item = v.get(key)
        if not present and defaults and "default" in sub:
            item, present = copy.deepcopy(sub["default"]), True
        if not present:
            if key in required:
                errors.append({"path": path + [key], "code": "required", "message": "is required"})
            continue
        out[key] = _walk(item, sub, path + [key], coerce, defaults, errors)
    for key, item in v.items():
        if key in props:
            continue
        if schema.get("additionalProperties") is False:
            errors.append({"path": path + [key], "code": "unknown_property", "message": "is not allowed"})
        else:
            out[key] = item
    return out


def validate(value: Any, schema: dict) -> List[dict]:
    errors: List[dict] = []
    _walk(value, schema, [], False, False, errors)
    return errors


def parse(value: Any, schema: dict, options: dict = None) -> dict:
    errors: List[dict] = []
    data = _walk(value, schema, [], bool((options or {}).get("coerce")), True, errors)
    return {"ok": False, "errors": errors} if errors else {"ok": True, "data": data}


async def generate_structured(opts: dict) -> dict:
    max_attempts = opts.get("maxAttempts")
    max_attempts = 3 if max_attempts is None else max_attempts
    if isinstance(max_attempts, bool) or not isinstance(max_attempts, (int, float)) \
            or max_attempts != int(max_attempts) or max_attempts < 1:
        raise ValueError("maxAttempts must be an integer >= 1")
    coerce = opts.get("coerce")
    coerce = True if coerce is None else coerce
    llm, schema = opts["llm"], opts["schema"]
    history = list(opts["messages"])  # never mutate the caller's list
    errors: List[dict] = []
    output = ""
    for attempt in range(1, int(max_attempts) + 1):
        output = await llm(list(history))  # an LLM failure propagates: no retry here
        try:
            value = json.loads(output)
        except ValueError as e:
            errors = [{"path": [], "code": "invalid_json", "message": f"invalid JSON: {e}"}]
        else:
            result = parse(value, schema, {"coerce": coerce})
            if result["ok"]:
                return {"data": result["data"], "attempts": attempt}
            errors = result["errors"]
        history.append({"role": "assistant", "content": output})
        history.append({"role": "user", "content": f"{FEEDBACK_HEADER}\n{format_errors(errors)}\n{FEEDBACK_FOOTER}"})
    raise StructuredOutputError(int(max_attempts), errors, output)
