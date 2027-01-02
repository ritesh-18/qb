# Approach
# L1: tokenize the template into text and {{tag}} tokens (honouring \{{ as a literal), parse the
#     tokens into a small tree, then render it; paths are looked up key by key in plain dicts.
# L2: the parser keeps a stack of open #if / #each blocks so nesting and mismatched closes are
#     caught up front; rendering keeps a stack of loop scopes for this / this.x / @index.
#     Values are appended as data (optionally through `escape`), never re-parsed.
# L3: partials are parsed and rendered in the current context with a depth counter.
#     build_prompt drops the lowest-priority (latest on ties) optional section until the
#     assembled text fits, recounting tokens after every drop.
#
# TemplateError and MissingVariableError are provided by the environment (see the starter).

PATH = re.compile(r"@index|this(?:\.[A-Za-z_][A-Za-z0-9_]*)*|[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*")
BLOCK = re.compile(r"#(if|each)\s+(.+)", re.S)


# ---------- tokenize + parse ----------

def _tokenize(src: str) -> List[tuple]:
    """Return ('text', value) and ('tag', body) tokens."""
    out: List[tuple] = []
    text = ""
    i = 0
    while i < len(src):
        j = src.find("{{", i)
        if j == -1:
            text += src[i:]
            break
        if j > 0 and src[j - 1] == "\\":
            text += src[i:j - 1] + "{{"  # \{{ is a literal "{{"
            i = j + 2
            continue
        text += src[i:j]
        k = src.find("}}", j + 2)
        if k == -1:
            raise TemplateError(f"unclosed tag at position {j}")
        if text:
            out.append(("text", text))
        text = ""
        out.append(("tag", src[j + 2:k].strip()))
        i = k + 2
    if text:
        out.append(("text", text))
    return out


def _check_path(path: str, tag: str) -> str:
    if not PATH.fullmatch(path):
        raise TemplateError(f"invalid tag: {{{{{tag}}}}}")
    return path


def _parse(src: str) -> List[dict]:
    root: List[dict] = []
    stack: List[dict] = []  # frames: {"node", "target", "in_else"}

    def current() -> List[dict]:
        return stack[-1]["target"] if stack else root

    for kind, value in _tokenize(src):
        if kind == "text":
            current().append({"t": "text", "value": value})
            continue
        b = value
        if b == "":
            raise TemplateError("empty tag {{}}")
        if b.startswith("#"):
            m = BLOCK.fullmatch(b)
            if not m:
                raise TemplateError(f"unknown block: {{{{{b}}}}}")
            path = _check_path(m.group(2).strip(), b)
            if m.group(1) == "if":
                node = {"t": "if", "path": path, "then": [], "else": []}
                target = node["then"]
            else:
                node = {"t": "each", "path": path, "body": []}
                target = node["body"]
            current().append(node)
            stack.append({"node": node, "target": target, "in_else": False})
        elif b.startswith("/"):
            top = stack.pop() if stack else None
            if top is None or "/" + top["node"]["t"] != b:
                raise TemplateError(f"unexpected {{{{{b}}}}}")
        elif b == "else":
            top = stack[-1] if stack else None
            if top is None or top["node"]["t"] != "if" or top["in_else"]:
                raise TemplateError("unexpected {{else}}")
            top["in_else"] = True
            top["target"] = top["node"]["else"]
        elif b.startswith(">"):
            name = b[1:].strip()
            if not name:
                raise TemplateError("partial needs a name")
            current().append({"t": "partial", "name": name})
        else:
            current().append({"t": "var", "path": _check_path(b, b)})
    if stack:
        open_node = stack[-1]["node"]
        raise TemplateError(f"unclosed block: {{{{#{open_node['t']} {open_node['path']}}}}}")
    return root


# ---------- render ----------

_MISSING = object()


def _lookup(path: str, ctx: dict):
    parts = path.split(".")
    if parts[0] in ("this", "@index"):
        if not ctx["scopes"]:
            raise TemplateError(f"{parts[0]} used outside {{{{#each}}}}")
        item, index = ctx["scopes"][-1]
        if parts[0] == "@index":
            return index
        cur = item
        parts = parts[1:]
    else:
        cur = ctx["vars"]
    for p in parts:
        if not isinstance(cur, dict) or p not in cur:
            return _MISSING
        cur = cur[p]
    return cur


def _truthy(v) -> bool:
    return v is not _MISSING and bool(v)  # None, False, 0, '' and [] are all falsy in Python too


def _to_str(v) -> str:
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v)


def _render_nodes(nodes: List[dict], ctx: dict) -> str:
    out: List[str] = []
    opts = ctx["opts"]
    for n in nodes:
        t = n["t"]
        if t == "text":
            out.append(n["value"])
        elif t == "var":
            v = _lookup(n["path"], ctx)
            if v is _MISSING or v is None:
                raise MissingVariableError(n["path"])
            if not isinstance(v, (str, int, float)):
                what = "an array" if isinstance(v, list) else "an object"
                raise TemplateError(f"cannot render {what} for {{{{{n['path']}}}}}")
            s = _to_str(v)
            escape = opts.get("escape")
            out.append(escape(s) if escape else s)  # inserted as data, never parsed again
        elif t == "if":
            branch = n["then"] if _truthy(_lookup(n["path"], ctx)) else n["else"]
            out.append(_render_nodes(branch, ctx))
        elif t == "each":
            items = _lookup(n["path"], ctx)
            if items is _MISSING or items is None:
                raise MissingVariableError(n["path"])
            if not isinstance(items, list):
                raise TemplateError(f"{{{{#each {n['path']}}}}} needs an array")
            for index, item in enumerate(items):
                out.append(_render_nodes(n["body"], dict(ctx, scopes=ctx["scopes"] + [(item, index)])))
        else:  # partial
            partials = opts.get("partials") or {}
            if n["name"] not in partials:
                raise TemplateError(f"unknown partial: {n['name']}")
            max_depth = opts.get("maxDepth", 10)
            if ctx["depth"] + 1 > max_depth:
                raise TemplateError(f"partial depth limit ({max_depth}) exceeded at {n['name']}")
            out.append(_render_nodes(_parse(partials[n["name"]]), dict(ctx, depth=ctx["depth"] + 1)))
    return "".join(out)


def render(template: str, vars: Dict[str, Any], opts: dict = None) -> str:
    return _render_nodes(_parse(template), {"vars": vars, "scopes": [], "opts": opts or {}, "depth": 0})


# ---------- L3: token-budgeted prompt ----------

def build_prompt(sections: List[dict], budget: int, count_tokens: Callable[[str], int],
                 separator: str = "\n\n") -> dict:
    if not isinstance(budget, (int, float)) or isinstance(budget, bool) or not math.isfinite(budget) or budget < 0:
        raise ValueError("budget must be a number >= 0")
    live = [s for s in sections if s["content"].strip() != ""]
    keep = [True] * len(live)
    dropped: List[str] = []

    def assemble() -> str:
        return separator.join(s["content"] for s, k in zip(live, keep) if k)

    text = assemble()
    tokens = count_tokens(text)
    while tokens > budget:
        # Lowest priority first; on a tie the later section goes (earlier ones usually set context).
        victim = None
        for i, s in enumerate(live):
            if keep[i] and not s.get("required") and (victim is None or s["priority"] <= live[victim]["priority"]):
                victim = i
        if victim is None:
            raise TemplateError(f"required sections need {tokens} tokens, over the budget of {budget}")
        keep[victim] = False
        dropped.append(live[victim]["name"])
        text = assemble()
        tokens = count_tokens(text)
    included = [s["name"] for s, k in zip(live, keep) if k]
    return {"text": text, "included": included, "dropped": dropped, "tokens": tokens}
