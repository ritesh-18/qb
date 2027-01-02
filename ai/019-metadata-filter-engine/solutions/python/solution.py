# Approach
# L1: parse the filter into a validated, copied tree of tuples, then evaluate it. Equality is
#     type-strict (True is not 1, 2022 is not '2022'); a missing/None field fails every comparison.
# L2: compile() parses once (validating the whole tree, optionally against a schema) and builds
#     nested closures, so calling the predicate never re-parses and later edits to the input
#     filter can't leak in.
# L3: to_sql() walks the same tree and emits COALESCE(<expr> <op> $n, FALSE) clauses with
#     every value passed as a numbered parameter; identifiers are checked against a strict regex.

# FilterError is provided by the environment (see the starter), so it is not redefined here.


CMP_OPS = ("eq", "ne", "gt", "gte", "lt", "lte")
RANGE_OPS = ("gt", "gte", "lt", "lte")
SQL_OP = {"eq": "=", "ne": "<>", "gt": ">", "gte": ">=", "lt": "<", "lte": "<="}
IDENT = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")


def _type_name(v) -> Optional[str]:
    """The JS typeof of a scalar: bool is checked before int because bool subclasses int."""
    if isinstance(v, bool):
        return "boolean"
    if isinstance(v, (int, float)):
        return "number"
    if isinstance(v, str):
        return "string"
    return None


def _same(a, b) -> bool:
    """JavaScript ===, for scalars."""
    return _type_name(a) is not None and _type_name(a) == _type_name(b) and a == b


def _check_field(field, schema) -> str:
    if not isinstance(field, str) or field == "":
        raise FilterError(f"field must be a non-empty string, got {field!r}")
    if schema is not None and field not in schema:
        raise FilterError(f"unknown field: {field}")
    return field


def _check_value(field: str, value, schema):
    t = _type_name(value)
    if t is None:
        raise FilterError(f"value for {field} must be a string, number or boolean")
    expected = schema.get(field) if schema else None
    if expected and t != expected:
        raise FilterError(f"type mismatch: {field} is {expected}, got {t}")
    return value


def _parse(f, schema) -> tuple:
    """Return a node: ('and'|'or', [nodes]) | ('not', node) | ('cmp', op, field, value) | ('in', field, values)."""
    if not isinstance(f, dict):
        raise FilterError(f"filter must be an object, got {f!r}")
    if len(f) != 1:
        raise FilterError(f"filter object must have exactly one operator, got {list(f)}")
    (op, arg), = f.items()

    if op in ("and", "or"):
        if not isinstance(arg, list):
            raise FilterError(f"{op} needs an array of filters")
        return (op, [_parse(c, schema) for c in arg])
    if op == "not":
        return ("not", _parse(arg, schema))
    if op != "in" and op not in CMP_OPS:
        raise FilterError(f"unknown operator: {op}")
    if not isinstance(arg, list) or len(arg) != 2:
        raise FilterError(f"{op} needs [field, value]")
    field = _check_field(arg[0], schema)

    if op == "in":
        if not isinstance(arg[1], list):
            raise FilterError(f"in needs an array of values for {field}")
        return ("in", field, tuple(_check_value(field, v, schema) for v in arg[1]))
    # Range on a boolean is the clearer error, so check it before the type check.
    if op in RANGE_OPS and (isinstance(arg[1], bool) or (schema or {}).get(field) == "boolean"):
        raise FilterError(f"operator {op} is not supported for booleans ({field})")
    return ("cmp", op, field, _check_value(field, arg[1], schema))


def _cmp(op: str, actual, value) -> bool:
    if actual is None:
        return False  # missing field: every comparison is false
    if op == "eq":
        return _same(actual, value)
    if op == "ne":
        return not _same(actual, value)
    t = _type_name(actual)
    if t not in ("number", "string") or t != _type_name(value):
        return False  # ranges compare number-number or string-string only
    if op == "gt":
        return actual > value
    if op == "gte":
        return actual >= value
    if op == "lt":
        return actual < value
    return actual <= value


def _build(n: tuple) -> Callable[[dict], bool]:
    kind = n[0]
    if kind == "and":
        children = [_build(c) for c in n[1]]
        return lambda m: all(c(m) for c in children)
    if kind == "or":
        children = [_build(c) for c in n[1]]
        return lambda m: any(c(m) for c in children)
    if kind == "not":
        child = _build(n[1])
        return lambda m: not child(m)
    if kind == "cmp":
        _, op, field, value = n
        return lambda m: _cmp(op, m.get(field), value)
    _, field, values = n
    return lambda m: m.get(field) is not None and any(_same(m.get(field), v) for v in values)


def evaluate(filter: Any, meta: Dict[str, Any]) -> bool:
    return _build(_parse(filter, None))(meta)


def compile(filter: Any, schema: Dict[str, str] = None) -> Callable[[Dict[str, Any]], bool]:
    return _build(_parse(filter, schema))


def to_sql(filter: Any, schema: Dict[str, str], opts: dict = None) -> dict:
    opts = opts or {}
    column = opts.get("column", "metadata")
    start = opts.get("startIndex", 1)
    if not isinstance(column, str) or not IDENT.fullmatch(column):
        raise FilterError(f"invalid column name: {column}")
    if not isinstance(start, int) or isinstance(start, bool) or start < 1:
        raise FilterError("startIndex must be a positive integer")
    params: List[Any] = []

    def expr(field: str) -> str:
        if not IDENT.fullmatch(field):  # field names go into the SQL text
            raise FilterError(f"invalid field name for SQL: {field}")
        text = f"{column}->>'{field}'"
        t = schema.get(field)
        if t == "number":
            return f"({text})::numeric"
        if t == "boolean":
            return f"({text})::boolean"
        return text

    def param(v) -> str:
        params.append(v)
        return f"${start + len(params) - 1}"

    def gen(n: tuple) -> str:
        kind = n[0]
        if kind in ("and", "or"):
            if not n[1]:
                return "TRUE" if kind == "and" else "FALSE"
            return "(" + f" {kind.upper()} ".join(gen(c) for c in n[1]) + ")"
        if kind == "not":
            return f"(NOT {gen(n[1])})"
        if kind == "cmp":
            _, op, field, value = n
            return f"COALESCE({expr(field)} {SQL_OP[op]} {param(value)}, FALSE)"
        _, field, values = n
        return f"COALESCE({expr(field)} = ANY({param(list(values))}), FALSE)"

    # COALESCE(..., FALSE) turns SQL NULL (missing key) into FALSE, matching evaluate() under NOT.
    sql = gen(_parse(filter, schema))
    return {"sql": sql, "params": params}
