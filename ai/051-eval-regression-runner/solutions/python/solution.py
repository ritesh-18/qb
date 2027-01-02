# L1: each check is a small predicate returning None (pass) or a failure message;
#     run_suite awaits the system per case, turning a raised error into a failed case.
# L2: a baseline is {id: passed}; comparing walks current results to classify
#     regressions / fixes / new cases, then gates on regression count and pass-rate drop.
# L3: run_repeated counts passes per case over N suite runs (all, none, or some = flaky);
#     flaky regressions are reported apart and ignored by the gate; report is plain markdown lines.
import json


def run_check(check, output):
    kind = check["type"]
    if kind == "contains":
        return None if check["value"] in output else 'missing "%s"' % check["value"]
    if kind == "notContains":
        return 'should not contain "%s"' % check["value"] if check["value"] in output else None
    if kind == "equals":
        return None if output.strip() == check["value"].strip() else 'expected "%s"' % check["value"]
    if kind == "regex":
        flags_text = check.get("flags") or ""
        flags = 0
        for ch in flags_text:
            flags |= {"i": re.IGNORECASE, "m": re.MULTILINE, "s": re.DOTALL}.get(ch, 0)
        if re.search(check["pattern"], output, flags):
            return None
        return "does not match /%s/%s" % (check["pattern"], flags_text)
    if kind == "maxLength":
        return None if len(output) <= check["value"] else "longer than %d chars" % check["value"]
    if kind == "json":
        try:
            json.loads(output)
            return None
        except ValueError:
            return "not valid JSON"
    raise ValueError("unknown check type: %s" % kind)


def _rate(passed, total):
    return 0 if total == 0 else passed / total


async def run_suite(system, cases):
    seen = set()
    for case in cases:
        if case["id"] in seen:
            raise ValueError("duplicate case id: %s" % case["id"])
        seen.add(case["id"])

    results = []
    for case in cases:
        try:
            output = await system(case["input"])
        except Exception as e:
            msg = str(e)
            results.append({"id": case["id"], "passed": False, "output": "",
                            "failures": ["system error: " + msg], "error": msg})
            continue
        failures = [f for f in (run_check(ch, output) for ch in case["checks"]) if f is not None]
        results.append({"id": case["id"], "passed": not failures, "output": output, "failures": failures})

    passed = sum(1 for r in results if r["passed"])
    return {"results": results, "passed": passed, "failed": len(results) - passed,
            "passRate": _rate(passed, len(results))}


def to_baseline(result):
    return {r["id"]: r["passed"] for r in result["results"]}


def compare_to_baseline(baseline, current, opts=None):
    opts = opts or {}
    flaky = set(opts.get("flaky") or [])
    regressions, flaky_regressions, fixes, new_cases = [], [], [], []
    seen = set()
    for r in current["results"]:
        rid = r["id"]
        seen.add(rid)
        if rid not in baseline:
            new_cases.append(rid)
            continue
        before = baseline[rid]
        if before and not r["passed"]:
            (flaky_regressions if rid in flaky else regressions).append(rid)
        if not before and r["passed"]:
            fixes.append(rid)

    removed = [rid for rid in baseline if rid not in seen]
    baseline_rate = _rate(sum(1 for v in baseline.values() if v), len(baseline))
    current_rate = current["passRate"]
    delta = current_rate - baseline_rate
    max_regressions = opts.get("maxRegressions")
    max_drop = opts.get("maxPassRateDrop")
    ok = (len(regressions) <= (0 if max_regressions is None else max_regressions)
          and -delta <= (0.05 if max_drop is None else max_drop) + 1e-9)  # float-noise tolerance
    return {"regressions": regressions, "flakyRegressions": flaky_regressions, "fixes": fixes,
            "newCases": new_cases, "removedCases": removed, "baselinePassRate": baseline_rate,
            "currentPassRate": current_rate, "passRateDelta": delta, "ok": ok}


async def run_repeated(system, cases, runs):
    if runs != int(runs) or runs < 1:
        raise ValueError("runs must be an integer >= 1")
    runs = int(runs)
    passes = {c["id"]: 0 for c in cases}
    for _ in range(runs):
        suite = await run_suite(system, cases)
        for r in suite["results"]:
            if r["passed"]:
                passes[r["id"]] += 1

    out = []
    for c in cases:
        p = passes[c["id"]]
        status = "pass" if p == runs else "fail" if p == 0 else "flaky"
        out.append({"id": c["id"], "passes": p, "runs": runs, "status": status})
    return {"runs": runs, "cases": out, "flaky": [c["id"] for c in out if c["status"] == "flaky"]}


def _pct(x):
    return "%.1f%%" % (x * 100)


def _items(lines):
    return lines if lines else ["_None_"]


def render_markdown_report(input):
    current = input["current"]
    comparison = input.get("comparison")
    repeated = input.get("repeated")

    lines = ["# Eval report", ""]
    if comparison:
        lines += ["**Status:** " + ("OK" if comparison["ok"] else "REGRESSED"), ""]
    pass_line = "**Pass rate:** %s (%d/%d)" % (_pct(current["passRate"]), current["passed"], len(current["results"]))
    if comparison:
        pass_line += ", baseline " + _pct(comparison["baselinePassRate"])
    lines += [pass_line, ""]

    if comparison:
        regressed = ["- `%s`" % i for i in comparison["regressions"]]
        regressed += ["- `%s` (flaky, ignored)" % i for i in comparison["flakyRegressions"]]
        lines += ["## Regressions"] + _items(regressed) + [""]
        lines += ["## Fixes"] + _items(["- `%s`" % i for i in comparison["fixes"]]) + [""]
    if repeated:
        flaky = ["- `%s` passed %d/%d runs" % (c["id"], c["passes"], c["runs"])
                 for c in repeated["cases"] if c["status"] == "flaky"]
        lines += ["## Flaky"] + _items(flaky) + [""]
    failures = ["- `%s`: %s" % (r["id"], "; ".join(r["failures"])) for r in current["results"] if not r["passed"]]
    lines += ["## Failures"] + _items(failures)
    return "\n".join(lines) + "\n"
