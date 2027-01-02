# L1: map each param spec to a JSON Schema node recursively; a tool's input is an object
#     schema with every param required and additionalProperties false.
# L2: optional params are left out of "required" (the flag never leaks into the schema);
#     enums are checked non-empty and unique; arrays and nested objects recurse.
# L3: render a TypeScript type (PascalCase name, quoted odd keys, parenthesised unions in
#     arrays); validate values by walking the schema and collecting "$.path: message" errors.

import json

NAME_RE = re.compile(r"[a-zA-Z0-9_-]{1,64}")
IDENT_RE = re.compile(r"[A-Za-z_$][A-Za-z0-9_$]*")


def _object_schema(props, description=None):
    properties = {}
    required = []
    for key, spec in props.items():
        properties[key] = to_json_schema(spec)
        if not spec.get("optional"):
            required.append(key)
    schema = {"type": "object"}
    if description:
        schema["description"] = description
    schema.update(properties=properties, required=required, additionalProperties=False)  # refuse invented fields
    return schema


def to_json_schema(spec: Any) -> dict:
    kind = spec.get("type")
    desc = {"description": spec["description"]} if spec.get("description") else {}
    if kind == "string":
        enum = spec.get("enum")
        if enum is not None:
            if not enum:
                raise Exception("enum must not be empty")
            if len(set(enum)) != len(enum):
                raise Exception("enum values must be unique")
            return {"type": "string", **desc, "enum": list(enum)}
        return {"type": "string", **desc}
    if kind in ("number", "integer", "boolean"):
        return {"type": kind, **desc}
    if kind == "array":
        return {"type": "array", **desc, "items": to_json_schema(spec["items"])}
    if kind == "object":
        return _object_schema(spec["properties"], spec.get("description"))
    raise TypeError(f"unsupported type: {kind}")


def build_tool(name: str, description: str, params: Dict[str, Any]) -> dict:
    if not NAME_RE.fullmatch(name):
        raise Exception(f'invalid tool name "{name}": use 1-64 letters, digits, _ or -')
    if not description.strip():
        raise Exception("tool description must not be empty")
    return {"name": name, "description": description, "input_schema": _object_schema(params)}


# ---------- L3: TypeScript ----------

def _prop_name(key):
    return key if IDENT_RE.fullmatch(key) else json.dumps(key)


def _pascal(name):
    return "".join(p[0].upper() + p[1:] for p in re.split(r"[_\-\s]+", name) if p)


def _ts_type(spec):
    kind = spec["type"]
    if kind == "string":
        enum = spec.get("enum")
        return " | ".join(json.dumps(v) for v in enum) if enum else "string"
    if kind in ("number", "integer"):
        return "number"
    if kind == "boolean":
        return "boolean"
    if kind == "array":
        inner = _ts_type(spec["items"])
        return (f"({inner})" if " | " in inner else inner) + "[]"
    # object
    props = spec["properties"]
    if not props:
        return "{}"
    fields = "; ".join(f"{_prop_name(k)}{'?' if s.get('optional') else ''}: {_ts_type(s)}" for k, s in props.items())
    return "{ " + fields + " }"


def to_type_script(name: str, params: Dict[str, Any]) -> str:
    type_name = _pascal(name)
    if not params:
        return f"type {type_name} = {{}};"
    lines = [f"type {type_name} = {{"]
    for k, s in params.items():
        if s.get("description"):
            lines.append(f"  /** {s['description']} */")
        lines.append(f"  {_prop_name(k)}{'?' if s.get('optional') else ''}: {_ts_type(s)};")
    lines.append("};")
    return "\n".join(lines)


# ---------- L3: validation ----------

def _is_number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _check(schema, value, path, errors):
    kind = schema["type"]
    if kind == "string":
        if not isinstance(value, str):
            errors.append(f"{path}: expected string")
        elif schema.get("enum") and value not in schema["enum"]:
            errors.append(f"{path}: must be one of {', '.join(schema['enum'])}")
    elif kind == "number":
        if not _is_number(value) or not math.isfinite(value):
            errors.append(f"{path}: expected number")
    elif kind == "integer":
        if not _is_number(value) or not math.isfinite(value) or value != int(value):
            errors.append(f"{path}: expected integer")
    elif kind == "boolean":
        if not isinstance(value, bool):
            errors.append(f"{path}: expected boolean")
    elif kind == "array":
        if not isinstance(value, list):
            errors.append(f"{path}: expected array")
            return
        for i, v in enumerate(value):
            _check(schema["items"], v, f"{path}[{i}]", errors)
    elif kind == "object":
        if not isinstance(value, dict):
            errors.append(f"{path}: expected object")
            return
        props = schema.get("properties") or {}
        required = set(schema.get("required") or [])
        for k, s in props.items():
            if k not in value:
                if k in required:
                    errors.append(f"{path}.{k}: is required")
                continue
            _check(s, value[k], f"{path}.{k}", errors)
        if schema.get("additionalProperties") is False:
            errors.extend(f"{path}.{k}: is not allowed" for k in value if k not in props)


def validate(schema: dict, value: Any) -> List[str]:
    errors = []
    _check(schema, value, "$", errors)
    return errors


def validate_examples(tool: dict, examples: List[Any]) -> List[dict]:
    out = []
    for index, ex in enumerate(examples):
        errors = validate(tool["input_schema"], ex)
        if errors:
            out.append({"index": index, "errors": errors})
    return out
