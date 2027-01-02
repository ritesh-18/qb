# Approach
# L1: loop: call the LLM on a copy of the history, append the assistant message, stop when it
#     asks for no tools; otherwise run each call (errors become tool-message text) and append
#     the results in call order. Usage is summed across responses.
# L2: run a turn's calls concurrently with asyncio.gather, bounded by a semaphore when
#     max_concurrency is finite; gather keeps results in call order.
# L3: guard rails checked each step: max_steps before calling the LLM, the token budget after a
#     tool-calling response, and repeat detection on name + canonical JSON of the arguments
#     (counted per batch before anything runs). Skipped calls still get a tool message.
import asyncio
import inspect
import json


def _dumps(v: Any) -> str:
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return json.dumps(v, ensure_ascii=False, separators=(",", ":"))


def canonical_json(value: Any) -> str:
    if isinstance(value, list):
        return "[" + ",".join(canonical_json(v) for v in value) + "]"
    if isinstance(value, dict):
        return "{" + ",".join(f"{_dumps(k)}:{canonical_json(value[k])}" for k in sorted(value)) + "}"
    return _dumps(value)


def _call_key(call: dict) -> str:
    try:
        return f"{call['name']}:{canonical_json(json.loads(call['arguments']))}"
    except ValueError:
        return f"{call['name']}:{call['arguments']}"


async def _run_tool(tools: dict, call: dict) -> str:
    tool = tools.get(call["name"])
    if tool is None:
        return f'Error: unknown tool "{call["name"]}"'
    try:
        args = json.loads(call["arguments"] or "{}")
    except ValueError:
        return "Error: invalid JSON arguments"
    if not isinstance(args, dict):
        return "Error: arguments must be a JSON object"
    try:
        result = tool(args)
        if inspect.isawaitable(result):  # tools may be sync or async
            result = await result
    except Exception as e:
        return f"Error: {getattr(e, 'message', None) or e}"
    if result is None:
        return ""
    return result if isinstance(result, str) else _dumps(result)


async def _map_limit(items: list, limit: float, fn: Callable[[Any], Awaitable[Any]]) -> list:
    """Run fn over items with at most `limit` in flight; results keep input order."""
    if math.isinf(limit):
        return list(await asyncio.gather(*(fn(x) for x in items)))
    sem = asyncio.Semaphore(int(limit))

    async def guarded(x):
        async with sem:
            return await fn(x)

    return list(await asyncio.gather(*(guarded(x) for x in items)))


async def run_agent(opts: dict) -> dict:
    max_steps = 10 if opts.get("maxSteps") is None else opts["maxSteps"]
    max_concurrency = math.inf if opts.get("maxConcurrency") is None else opts["maxConcurrency"]
    max_repeats = 2 if opts.get("maxRepeats") is None else opts["maxRepeats"]
    max_tokens = opts.get("maxTokens")
    if isinstance(max_steps, bool) or max_steps != int(max_steps) or max_steps < 1:
        raise ValueError("maxSteps must be an integer >= 1")
    if not max_concurrency >= 1:
        raise ValueError("maxConcurrency must be >= 1")

    llm, tools = opts["llm"], opts["tools"]
    messages = list(opts["messages"])  # never mutate the caller's list
    usage = {"inputTokens": 0, "outputTokens": 0}
    seen: Counter = Counter()
    steps = 0

    def finish(stop_reason: str, output: Optional[str]) -> dict:
        return {"output": output, "messages": messages, "steps": steps, "stopReason": stop_reason, "usage": dict(usage)}

    def skip_all(calls: List[dict], why: str) -> None:
        # Keep the transcript valid: every tool call needs a tool message.
        for c in calls:
            messages.append({"role": "tool", "toolCallId": c["id"], "content": f"Skipped: {why}"})

    while True:
        if steps >= max_steps:
            return finish("max_steps", None)
        steps += 1
        res = await llm(list(messages))
        res_usage = res.get("usage") or {}
        usage["inputTokens"] += res_usage.get("inputTokens") or 0
        usage["outputTokens"] += res_usage.get("outputTokens") or 0

        calls = res.get("toolCalls") or []
        if not calls:
            messages.append({"role": "assistant", "content": res.get("content")})
            return finish("done", res.get("content"))
        messages.append({"role": "assistant", "content": res.get("content"), "toolCalls": calls})

        if max_tokens is not None and usage["inputTokens"] + usage["outputTokens"] >= max_tokens:
            skip_all(calls, "token budget exceeded")
            return finish("budget", None)

        counts = seen.copy()  # count the whole batch before running any of it
        for c in calls:
            counts[_call_key(c)] += 1
        if any(n > max_repeats for n in counts.values()):
            skip_all(calls, "repeated call")
            return finish("repeated_call", None)
        seen = counts

        results = await _map_limit(calls, max_concurrency, lambda c: _run_tool(tools, c))
        for c, content in zip(calls, results):
            messages.append({"role": "tool", "toolCallId": c["id"], "content": content})
