# L1: filter checks by stage, run them in order, record pass/fail (+ reason) per check; guard runs
#     input checks, calls the LLM only if allowed, then runs output checks on its reply.
# L2: severities: a failing 'warn' check is listed in warnings, a failing 'block' check blocks and
#     short-circuits (later checks are 'skipped'); a check that raises is an 'error' (fail closed).
# L3: each check runs under asyncio.wait_for with its own timeout (or the default); a timeout
#     fails closed unless onTimeout is 'pass' (then it only warns) and sets the check's abort
#     signal. 'parallel' mode runs all checks with asyncio.gather; results keep check order.

import asyncio
import inspect
import time


class _AbortSignal:
    """Minimal stand-in for AbortSignal: checks can poll `aborted`."""

    def __init__(self):
        self.aborted = False


class _Timeout(Exception):
    pass


def _is_failure(outcome: dict, check: dict) -> bool:
    if outcome["status"] in ("fail", "error"):
        return True
    if outcome["status"] == "timeout":
        return check.get("onTimeout", "fail") == "fail"  # fail closed by default
    return False


class GuardrailsPipeline:  # L1, L2, L3
    def __init__(self, checks: List[dict], opts: dict = None):
        opts = opts or {}
        seen = set()
        for c in checks:
            if c["name"] in seen:
                raise ValueError(f"duplicate check name: {c['name']}")
            seen.add(c["name"])
            if c.get("timeoutMs") is not None and not c["timeoutMs"] > 0:
                raise ValueError(f"timeoutMs must be > 0 ({c['name']})")
        self._checks = list(checks)
        self._now = opts.get("now") or (lambda: time.time() * 1000)
        self._mode = opts.get("mode", "sequential")
        self._default_timeout_ms = opts.get("defaultTimeoutMs", 1000)
        if not self._default_timeout_ms > 0:
            raise ValueError("defaultTimeoutMs must be > 0")

    async def run_input(self, text: str) -> dict:
        return await self._run_stage("input", text)

    async def run_output(self, text: str) -> dict:
        return await self._run_stage("output", text)

    async def guard(self, input: str, llm: Callable[[str], str]) -> dict:
        input_report = await self.run_input(input)
        if not input_report["allowed"]:
            return {"status": "blocked-input", "output": None, "inputReport": input_report, "outputReport": None}
        output = llm(input)  # LLM errors propagate to the caller
        if inspect.isawaitable(output):
            output = await output
        output_report = await self.run_output(output)
        if not output_report["allowed"]:
            return {"status": "blocked-output", "output": None, "inputReport": input_report, "outputReport": output_report}
        return {"status": "ok", "output": output, "inputReport": input_report, "outputReport": output_report}

    async def _run_stage(self, stage: str, text: str) -> dict:
        checks = [c for c in self._checks if c["stage"] == stage]
        started = self._now()
        if self._mode == "parallel":
            results = list(await asyncio.gather(*(self._run_one(c, text) for c in checks)))
        else:
            results, blocked = [], False
            for c in checks:
                if blocked:
                    # short-circuit: once blocked, later checks cost time and money for nothing
                    results.append({"name": c["name"], "status": "skipped",
                                    "severity": c.get("severity", "block"), "durationMs": 0})
                    continue
                r = await self._run_one(c, text)
                results.append(r)
                if r["severity"] == "block" and _is_failure(r, c):
                    blocked = True

        blocked_by, warnings = None, []
        for r, c in zip(results, checks):
            if _is_failure(r, c):
                if r["severity"] == "block":
                    blocked_by = blocked_by or r["name"]
                else:
                    warnings.append(r["name"])
            elif r["status"] == "timeout":  # degraded pass (onTimeout: 'pass')
                warnings.append(r["name"])

        return {"stage": stage, "allowed": blocked_by is None, "blockedBy": blocked_by,
                "warnings": warnings, "results": results, "totalMs": self._now() - started}

    async def _run_one(self, check: dict, text: str) -> dict:
        severity = check.get("severity", "block")
        timeout_ms = check.get("timeoutMs") or self._default_timeout_ms
        signal = _AbortSignal()
        start = self._now()

        async def work():
            res = check["run"](text, {"signal": signal})
            return (await res) if inspect.isawaitable(res) else res

        try:
            try:
                res = await asyncio.wait_for(work(), timeout_ms / 1000)
            except asyncio.TimeoutError:
                signal.aborted = True
                raise _Timeout(f"timed out after {timeout_ms:g}ms")
            outcome = {"name": check["name"], "status": "pass" if res["pass"] else "fail",
                       "severity": severity, "durationMs": self._now() - start}
            if res.get("reason") is not None:
                outcome["reason"] = res["reason"]
            return outcome
        except Exception as e:  # a check that raises counts as a failure (fail closed)
            status = "timeout" if isinstance(e, _Timeout) else "error"
            return {"name": check["name"], "status": status, "severity": severity,
                    "reason": str(e), "durationMs": self._now() - start}
