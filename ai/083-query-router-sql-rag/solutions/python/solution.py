# L1: a small tokenizer (words, quoted identifiers, strings with '' escapes, numbers,
#     placeholders, punctuation) that refuses comments; then one statement only, starting
#     with SELECT/WITH, and no write keyword anywhere outside string literals.
# L2: find every FROM/JOIN table reference (with aliases), check tables and columns against
#     the allow-list (qualified or bare, no SELECT *), then cap or append the top-level LIMIT
#     via text edits applied right to left.
# L3: refuse placeholders, then replace each scoped table reference with a filtered
#     subquery "(SELECT * FROM t WHERE col = $1) AS alias"; the tenant id goes in params.
#
# SqlGuardError(code, message) is provided by the question.

FORBIDDEN = {
    "insert", "update", "delete", "drop", "alter", "create", "truncate", "grant", "revoke", "merge",
    "exec", "execute", "call", "copy", "attach", "detach", "pragma", "into", "vacuum", "lock",
}

KEYWORDS = {
    "select", "from", "where", "and", "or", "not", "as", "join", "inner", "left", "right", "outer", "full",
    "cross", "on", "using", "group", "by", "order", "asc", "desc", "limit", "offset", "having", "in", "is",
    "null", "like", "ilike", "between", "distinct", "case", "when", "then", "else", "end", "true", "false",
    "union", "intersect", "except", "all", "with", "exists", "any", "nulls", "first", "last", "interval",
    "current_date", "current_timestamp",
}

MULTI_OPS = ["<=", ">=", "<>", "!=", "||", "::"]

WORD_RE = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")
NUM_RE = re.compile(r"\d+(\.\d+)?")
PARAM_RE = re.compile(r"\$\d+|\?")
IDENT_RE = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")


def _tok(kind, text, value, start, end):
    return {"kind": kind, "text": text, "value": value, "start": start, "end": end}


def _tokenize(sql):
    out = []
    i, n = 0, len(sql)
    while i < n:
        c = sql[i]
        if c.isspace():
            i += 1
            continue
        start = i
        if sql.startswith("--", i) or sql.startswith("/*", i):
            # Comments can hide a second statement from naive checks. Refuse them.
            raise SqlGuardError("COMMENT", "SQL comments are not allowed")
        if c in "'\"":
            i += 1
            value = []
            while True:
                if i >= n:
                    raise SqlGuardError("PARSE", "unterminated quote")
                if sql[i] == c:
                    if i + 1 < n and sql[i + 1] == c:  # doubled quote = escaped quote
                        value.append(c)
                        i += 2
                        continue
                    i += 1
                    break
                value.append(sql[i])
                i += 1
            v = "".join(value)
            kind = "string" if c == "'" else "qident"
            out.append(_tok(kind, sql[start:i], v.lower() if kind == "qident" else v, start, i))
            continue
        m = WORD_RE.match(sql, i) or NUM_RE.match(sql, i) or PARAM_RE.match(sql, i)
        if m:
            text = m.group(0)
            kind = "word" if text[0].isalpha() or text[0] == "_" else "number" if text[0].isdigit() else "param"
            i = m.end()
            out.append(_tok(kind, text, text.lower() if kind == "word" else text, start, i))
            continue
        op = next((o for o in MULTI_OPS if sql.startswith(o, i)), c)
        i += len(op)
        out.append(_tok("punct", op, op, start, i))
    return out


def _at(toks, i):
    return toks[i] if 0 <= i < len(toks) else None


def _is_p(t, p):
    return t is not None and t["kind"] == "punct" and t["value"] == p


def _is_w(t, w):
    return t is not None and t["kind"] == "word" and t["value"] == w


def _is_ident(t):
    return t is not None and (t["kind"] == "qident" or (t["kind"] == "word" and t["value"] not in KEYWORDS))


def _parse_read_only(sql):
    """L1: tokens of one read-only statement, without a trailing semicolon."""
    toks = _tokenize(sql)
    if toks and _is_p(toks[-1], ";"):
        toks.pop()
    if any(_is_p(t, ";") for t in toks):
        raise SqlGuardError("MULTI_STATEMENT", "only one statement is allowed")
    first = _at(toks, 0)
    if not _is_w(first, "select") and not _is_w(first, "with"):
        raise SqlGuardError("NOT_SELECT", "only SELECT queries are allowed")
    for t in toks:
        if t["kind"] == "word" and t["value"] in FORBIDDEN:
            raise SqlGuardError("FORBIDDEN_KEYWORD", f"keyword not allowed: {t['value'].upper()}")
    return toks


def assert_select_only(sql: str) -> None:
    _parse_read_only(sql)


def _find_table_refs(toks):
    refs = []
    for i, t in enumerate(toks):
        if not (_is_w(t, "from") or _is_w(t, "join")):
            continue
        j = i + 1
        while True:
            name = _at(toks, j)
            if name is None or _is_p(name, "("):
                break  # derived table: its inner FROM is handled on its own
            if not _is_ident(name):
                raise SqlGuardError("PARSE", f'expected a table name at "{name["text"]}"')
            if _is_p(_at(toks, j + 1), "."):
                raise SqlGuardError("TABLE_NOT_ALLOWED", "schema-qualified table names are not allowed")
            to, alias = j, None
            if _is_w(_at(toks, j + 1), "as") and _is_ident(_at(toks, j + 2)):
                alias, to = toks[j + 2]["value"], j + 2
            elif _is_ident(_at(toks, j + 1)):
                alias, to = toks[j + 1]["value"], j + 1
            refs.append({"table": name["value"], "alias": alias, "from": j, "to": to})
            if not _is_p(_at(toks, to + 1), ","):
                break
            j = to + 2  # FROM a, b
    return refs


def _analyse(sql, policy):
    max_limit = policy["maxLimit"]
    if max_limit != int(max_limit) or max_limit < 1:
        raise ValueError("maxLimit must be a positive integer")
    max_limit = int(max_limit)
    toks = _parse_read_only(sql)
    if not _is_w(toks[0], "select"):
        raise SqlGuardError("UNSUPPORTED", "WITH queries are not supported by the policy check")
    allowed = {t.lower(): {c.lower() for c in cols} for t, cols in policy["tables"].items()}

    refs = _find_table_refs(toks)
    for r in refs:
        if r["table"] not in allowed:
            raise SqlGuardError("TABLE_NOT_ALLOWED", f"table not allowed: {r['table']}")

    # Names that refer to a table: the table itself or its alias.
    table_of = {}
    for r in refs:
        table_of[r["table"]] = r["table"]
        if r["alias"]:
            table_of[r["alias"]] = r["table"]
    # Other names that are not real columns: AS aliases and derived-table aliases.
    aliases = {
        t["value"] for i, t in enumerate(toks)
        if (_is_w(_at(toks, i - 1), "as") or _is_p(_at(toks, i - 1), ")")) and _is_ident(t)
    }
    skip = {k for r in refs for k in range(r["from"], r["to"] + 1)}
    visible = {c for r in refs for c in allowed[r["table"]]}

    i = 0
    while i < len(toks):
        t = toks[i]
        prev = _at(toks, i - 1)
        if i in skip:
            pass
        elif _is_p(t, "*"):
            if _is_w(prev, "select") or _is_w(prev, "distinct") or _is_p(prev, ","):
                raise SqlGuardError("COLUMN_NOT_ALLOWED", "SELECT * is not allowed: name the columns")
        elif not _is_ident(t) or _is_w(prev, "as"):
            pass
        elif t["kind"] == "word" and _is_p(_at(toks, i + 1), "("):
            pass  # function name
        elif _is_p(_at(toks, i + 1), "."):
            col = _at(toks, i + 2)
            table = table_of.get(t["value"])
            i += 2
            if table is None:
                if t["value"] not in aliases:  # else: column of a derived table, checked inside it
                    raise SqlGuardError("TABLE_NOT_ALLOWED", f"unknown table or alias: {t['value']}")
            elif _is_p(col, "*"):
                raise SqlGuardError("COLUMN_NOT_ALLOWED", f"{t['value']}.* is not allowed: name the columns")
            elif col is None or col["value"] not in allowed[table]:
                raise SqlGuardError("COLUMN_NOT_ALLOWED", f"column not allowed: {table}.{col['value'] if col else None}")
        elif t["value"] in aliases or t["value"] in table_of:
            pass
        elif t["value"] not in visible:
            raise SqlGuardError("COLUMN_NOT_ALLOWED", f"column not allowed: {t['value']}")
        i += 1

    # LIMIT: only the top level (paren depth 0) limits the rows returned.
    edits = []
    depth, limit_at = 0, -1
    for i, t in enumerate(toks):
        if _is_p(t, "("):
            depth += 1
        elif _is_p(t, ")"):
            depth -= 1
        elif depth == 0 and _is_w(t, "limit"):
            limit_at = i
    end = toks[-1]["end"]
    if limit_at == -1:
        edits.append((end, end, f" LIMIT {max_limit}"))
    else:
        n = _at(toks, limit_at + 1)
        if n is not None and n["kind"] == "number" and n["value"].isdigit():
            if int(n["value"]) > max_limit:
                edits.append((n["start"], n["end"], str(max_limit)))
        elif _is_w(n, "all"):
            edits.append((n["start"], n["end"], str(max_limit)))
        else:
            raise SqlGuardError("PARSE", "LIMIT must be followed by an integer")
    return toks, refs, edits, end


def _apply(sql, end, edits):
    out = sql[:end]  # drops a trailing semicolon and whitespace
    for start, stop, text in sorted(edits, key=lambda e: -e[0]):
        out = out[:start] + text + out[stop:]
    return out.strip()


def enforce_policy(sql: str, policy: dict) -> str:
    _, _, edits, end = _analyse(sql, policy)
    return _apply(sql, end, edits)


def inject_tenant_filter(sql: str, policy: dict, scope: dict) -> dict:
    column = scope["column"]
    if not IDENT_RE.fullmatch(column):
        raise Exception(f"invalid tenant column name: {column}")
    tenant_id = scope.get("tenantId")
    if not isinstance(tenant_id, str) or tenant_id == "":
        raise Exception("tenantId must be a non-empty string")
    if any(t["kind"] == "param" for t in _tokenize(sql)):
        raise SqlGuardError("PARAM", "generated SQL must not contain placeholders")
    toks, refs, edits, end = _analyse(sql, policy)
    tables = scope.get("tables")
    scoped = {t.lower() for t in (tables if tables is not None else policy["tables"].keys())}
    for r in refs:
        if r["table"] not in scoped:
            continue
        name = toks[r["from"]]["text"]
        alias = toks[r["to"]]["text"] if r["alias"] is not None else name
        # Wrapping the table keeps the filter correct whatever the WHERE clause says (OR, subqueries, joins).
        edits.append((toks[r["from"]]["start"], toks[r["to"]]["end"],
                      f"(SELECT * FROM {name} WHERE {column} = $1) AS {alias}"))
    return {"sql": _apply(sql, end, edits), "params": [tenant_id]}
