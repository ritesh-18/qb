# L1: each prompt keeps an append-only list of versions (index = version - 1); registering
#     the latest template again is a no-op; variables are the unique {{ name }} slots, and
#     render fills them in a single regex pass (values are never expanded again).
# L2: labels map to version numbers; a ref is a version number, "latest" or a label.
#     diff is a line diff from an LCS table, walked front to back.
# L3: moving a label pushes its old version onto a per-label history stack, so rollback
#     pops it; usage is summed per version and averaged on demand.

import time

VAR_RE = re.compile(r"\{\{\s*(\w+)\s*\}\}")
LABEL_RE = re.compile(r"[a-z][a-z0-9-]*")


class NotFoundError(Exception):
    pass


def _js_str(v):
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v)


def _line_diff(a, b):
    # dp[i][j] = LCS length of a[i:] and b[j:]
    dp = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(len(a) - 1, -1, -1):
        for j in range(len(b) - 1, -1, -1):
            dp[i][j] = dp[i + 1][j + 1] + 1 if a[i] == b[j] else max(dp[i + 1][j], dp[i][j + 1])
    out = []
    i = j = 0
    while i < len(a) and j < len(b):
        if a[i] == b[j]:
            out.append({"op": " ", "line": a[i]})
            i += 1
            j += 1
        elif dp[i + 1][j] >= dp[i][j + 1]:
            out.append({"op": "-", "line": a[i]})
            i += 1
        else:
            out.append({"op": "+", "line": b[j]})
            j += 1
    out.extend({"op": "-", "line": x} for x in a[i:])
    out.extend({"op": "+", "line": x} for x in b[j:])
    return out


class PromptRegistry:
    def __init__(self, opts: dict = None):
        self._now = (opts or {}).get("now") or (lambda: int(time.time() * 1000))
        # name -> {"versions": [...], "labels": {label: n}, "history": {label: [n...]}, "usage": {n: {...}}}
        self._prompts = {}

    def register(self, name: str, template: str, note: str = None) -> dict:
        if not name.strip():
            raise Exception("prompt name must not be empty")
        if not template.strip():
            raise Exception("template must not be empty")
        entry = self._prompts.get(name) or {"versions": [], "labels": {}, "history": {}, "usage": {}}
        versions = entry["versions"]
        if versions and versions[-1]["template"] == template:
            return self._copy(versions[-1])  # no-op re-register
        v = {
            "name": name,
            "version": len(versions) + 1,
            "template": template,
            "variables": list(dict.fromkeys(VAR_RE.findall(template))),
            "createdAt": self._now(),
        }
        if note is not None:
            v["note"] = note
        versions.append(v)
        self._prompts[name] = entry
        return self._copy(v)

    def get(self, name: str, ref: Any = None) -> dict:
        return self._copy(self._resolve(name, ref))

    def list(self, name: str) -> List[dict]:
        return [self._copy(v) for v in self._entry(name)["versions"]]

    def render(self, name: str, vars: Dict[str, Any], ref: Any = None) -> str:
        v = self._resolve(name, ref)
        missing = [x for x in v["variables"] if x not in vars]
        if missing:
            raise Exception(f"missing variable: {', '.join(missing)}")
        # One pass: a value that itself contains {{x}} is not expanded again.
        return VAR_RE.sub(lambda m: _js_str(vars[m.group(1)]), v["template"])

    def set_label(self, name: str, label: str, version: int) -> None:
        if not LABEL_RE.fullmatch(label) or label == "latest":
            raise Exception(f"invalid label: {label}")
        entry = self._entry(name)
        version = self._version_number(entry, version, name)
        prev = entry["labels"].get(label)
        if prev == version:
            return
        if prev is not None:
            entry["history"].setdefault(label, []).append(prev)
        entry["labels"][label] = version

    def labels(self, name: str) -> Dict[str, int]:
        return dict(self._entry(name)["labels"])

    def diff(self, name: str, from_ref: Any, to_ref: Any) -> List[dict]:
        a = self._resolve(name, from_ref)["template"].split("\n")
        b = self._resolve(name, to_ref)["template"].split("\n")
        return _line_diff(a, b)

    def rollback(self, name: str, label: str) -> dict:
        entry = self._entry(name)
        if label not in entry["labels"]:
            raise NotFoundError(f"{name} has no label {label}")
        history = entry["history"].get(label)
        if not history:
            raise Exception(f"label {label} has no previous version to roll back to")
        prev = history.pop()
        entry["labels"][label] = prev  # not pushed to history: rolling back twice walks further back
        return self._copy(entry["versions"][prev - 1])

    def record_usage(self, name: str, version: int, usage: dict) -> None:
        entry = self._entry(name)
        version = self._version_number(entry, version, name)
        if usage["latencyMs"] < 0 or usage["tokens"] < 0:
            raise ValueError("latency and tokens must be >= 0")
        s = entry["usage"].setdefault(version, {"calls": 0, "ok": 0, "latency": 0, "tokens": 0})
        s["calls"] += 1
        s["ok"] += 1 if usage["success"] else 0
        s["latency"] += usage["latencyMs"]
        s["tokens"] += usage["tokens"]

    def stats(self, name: str) -> List[dict]:
        entry = self._entry(name)
        out = []
        for v in entry["versions"]:
            n = v["version"]
            s = entry["usage"].get(n)
            if s is None:
                out.append({"version": n, "calls": 0, "successRate": 0, "avgLatencyMs": 0, "avgTokens": 0})
            else:
                c = s["calls"]
                out.append({"version": n, "calls": c, "successRate": s["ok"] / c,
                            "avgLatencyMs": s["latency"] / c, "avgTokens": s["tokens"] / c})
        return out

    # ---------- internals ----------

    def _entry(self, name):
        entry = self._prompts.get(name)
        if entry is None:
            raise NotFoundError(f"unknown prompt: {name}")
        return entry

    @staticmethod
    def _version_number(entry, version, name):
        if not (isinstance(version, (int, float)) and version == int(version) and 1 <= version <= len(entry["versions"])):
            raise NotFoundError(f"{name} has no version {_js_str(version)}")
        return int(version)

    def _resolve(self, name, ref):
        entry = self._entry(name)
        if isinstance(ref, (int, float)) and not isinstance(ref, bool):
            n = ref
        elif ref is None or ref == "latest":
            n = len(entry["versions"])
        else:
            n = entry["labels"].get(ref)
        if n is None or n != int(n) or not 1 <= n <= len(entry["versions"]):
            raise NotFoundError(f"{name} has no version {_js_str(ref)}")
        return entry["versions"][int(n) - 1]

    @staticmethod
    def _copy(v):
        return {**v, "variables": list(v["variables"])}
