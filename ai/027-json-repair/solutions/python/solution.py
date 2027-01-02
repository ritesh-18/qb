# Approach
# L1: collect candidates (fenced code block bodies, then string-aware balanced {...}/[...] spans)
#     and return the first one that parses, else the first one.
# L2: a single left-to-right pass that copies double-quoted strings verbatim and rewrites
#     everything else: single quotes, unquoted keys, Python literals, comments, trailing commas.
# L3: recursive schema validation collecting every issue with a JSON path, plus a repair prompt
#     that echoes the problems, the schema and (truncated) previous output.
import json

REPAIR_INSTRUCTION = (
    "Your previous response was not valid. Fix these problems and reply with only the corrected JSON, "
    "with no explanation and no code fences."
)

_FENCE = re.compile(r"```[a-zA-Z0-9_-]*[^\S\n]*\n([\s\S]*?)```")
_WORD = re.compile(r"[A-Za-z0-9_$]*")
_PY_WORDS = {"True": "true", "False": "false", "None": "null"}


def _reject_constant(name: str):
    raise SyntaxError(f"Unexpected token {name} in JSON")


def _json_parse(s: str) -> Any:
    """JSON.parse semantics: strict JSON, SyntaxError on failure."""
    try:
        return json.loads(s, parse_constant=_reject_constant)
    except json.JSONDecodeError as e:
        raise SyntaxError(str(e)) from None


def _stringify(v: Any, indent: Optional[int] = None) -> str:
    if indent is None:
        return json.dumps(v, ensure_ascii=False, separators=(",", ":"))
    return json.dumps(v, ensure_ascii=False, indent=indent)


def _parses(s: str) -> bool:
    try:
        _json_parse(s)
        return True
    except SyntaxError:
        return False


# ---------- L1 ----------

def _balanced_spans(text: str) -> List[str]:
    out = []
    start = 0
    n = len(text)
    while start < n:
        if text[start] not in "{[":
            start += 1
            continue
        depth, quote, i, end = 0, None, start, None
        while i < n:
            c = text[i]
            if quote:
                if c == "\\":
                    i += 1
                elif c == quote:
                    quote = None
            elif c in "\"'":
                quote = c
            elif c in "{[":
                depth += 1
            elif c in "}]":
                depth -= 1
                if depth == 0:
                    end = i
                    break
            i += 1
        if end is None:
            start += 1
        else:
            out.append(text[start: end + 1])
            start = end + 1  # keep searching after this span
    return out


def extract_json(text: str) -> Optional[str]:
    candidates = []
    for m in _FENCE.finditer(text):
        body = m.group(1).strip()
        if body.startswith(("{", "[")):
            candidates.append(body)
    candidates.extend(_balanced_spans(text))
    return next((c for c in candidates if _parses(c)), candidates[0] if candidates else None)


def parse_llm_json(text: str) -> Any:
    candidate = extract_json(text)
    if candidate is None:
        raise Exception("no JSON found in model output")
    return _json_parse(candidate)


# ---------- L2 ----------

def repair_json(text: str) -> str:
    out: List[str] = []
    i, n = 0, len(text)
    while i < n:
        c = text[i]
        if c == '"':  # copy a double-quoted string verbatim
            j = i + 1
            while j < n and text[j] != '"':
                j += 2 if text[j] == "\\" else 1
            out.append(text[i: j + 1])
            i = j + 1
        elif c == "'":  # single-quoted string -> double-quoted
            j, body = i + 1, []
            while j < n and text[j] != "'":
                if text[j] == "\\" and text[j + 1: j + 2] == "'":
                    body.append("'")
                    j += 2
                elif text[j] == "\\":
                    body.append(text[j: j + 2])
                    j += 2
                elif text[j] == '"':
                    body.append('\\"')
                    j += 1
                else:
                    body.append(text[j])
                    j += 1
            out.append('"' + "".join(body) + '"')
            i = j + 1
        elif text.startswith("//", i):
            while i < n and text[i] != "\n":
                i += 1
        elif text.startswith("/*", i):
            end = text.find("*/", i + 2)
            i = n if end == -1 else end + 2
        elif c.isascii() and (c.isalpha() or c in "_$"):
            m = _WORD.match(text, i)
            word, j = m.group(0), m.end()
            k = j
            while k < n and text[k].isspace():
                k += 1
            if k < n and text[k] == ":":
                out.append(json.dumps(word))  # unquoted key
            else:
                out.append(_PY_WORDS.get(word, word))
            i = j
        elif c in "}]":
            joined = re.sub(r",\s*$", "", "".join(out))  # drop a trailing comma
            out = [joined, c]
            i += 1
        else:
            out.append(c)
            i += 1
    return "".join(out)


def parse_lenient(text: str) -> Any:
    candidate = extract_json(text)
    if candidate is None:
        raise SyntaxError("no JSON found in model output")
    try:
        return _json_parse(candidate)
    except SyntaxError:
        return _json_parse(repair_json(candidate))


# ---------- L3 ----------

def _type_of(v: Any) -> str:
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


def _is_integer(v: Any) -> bool:
    return _type_of(v) == "number" and math.isfinite(v) and float(v).is_integer()


def _same(a: Any, b: Any) -> bool:
    return _type_of(a) == _type_of(b) and a == b


def validate(value: Any, schema: dict, path: str = "$") -> List[dict]:
    actual = _type_of(value)
    expected = schema["type"]
    ok = _is_integer(value) if expected == "integer" else expected == actual
    if not ok:
        return [{"path": path, "message": f"expected {expected}, got {actual}"}]
    if expected == "object":
        issues = [
            {"path": f"{path}.{key}", "message": "missing required property"}
            for key in schema.get("required") or []
            if key not in value
        ]
        for key, sub in schema["properties"].items():
            if key in value:
                issues.extend(validate(value[key], sub, f"{path}.{key}"))
        return issues
    if expected == "array":
        return [issue for i, item in enumerate(value) for issue in validate(item, schema["items"], f"{path}[{i}]")]
    enum = schema.get("enum")
    if enum is not None and not any(_same(value, e) for e in enum):
        return [{"path": path, "message": "must be one of: " + ", ".join(_stringify(e) for e in enum)}]
    return []


def build_repair_prompt(previous_output: str, issues: List[dict], schema: dict, max_echo_chars: int = 2000) -> str:
    echo = previous_output
    if len(previous_output) > max_echo_chars:
        echo = previous_output[:max_echo_chars] + "\n...[truncated]"
    return "\n".join([
        REPAIR_INSTRUCTION,
        "",
        "Problems:",
        *(f"- {i['path']}: {i['message']}" for i in issues),
        "",
        "Schema:",
        _stringify(schema, indent=2),
        "",
        "Previous response:",
        echo,
    ])


def check_llm_output(text: str, schema: dict) -> dict:
    try:
        value = parse_lenient(text)
    except SyntaxError as e:
        issues = [{"path": "$", "message": f"invalid JSON: {e}"}]
        return {"ok": False, "issues": issues, "repairPrompt": build_repair_prompt(text, issues, schema)}
    issues = validate(value, schema)
    if not issues:
        return {"ok": True, "value": value}
    return {"ok": False, "issues": issues, "repairPrompt": build_repair_prompt(text, issues, schema)}
