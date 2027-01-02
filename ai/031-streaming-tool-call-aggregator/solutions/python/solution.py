# Approach
# L1: append non-empty content deltas to a list of text parts and emit a 'text' event for each.
# L2: keep one slot per tool-call index (id set once, name/arguments appended); assembled calls
#     are read back sorted by index and their arguments json-parsed ('' means {}).
# L3: events fire as fragments arrive (start once id and name are known); a finish_reason
#     closes every call, emits 'finish', and locks the aggregator. result() reports per-call
#     errors instead of throwing.
import json


class MessageAggregator:
    def __init__(self, opts: dict = None):
        self._emit = (opts or {}).get("onEvent") or (lambda e: None)
        self._text_parts: List[str] = []
        self._slots: Dict[int, dict] = {}
        self._finish: Optional[str] = None

    # ---------- L1 ----------

    def push(self, chunk: dict) -> None:
        if self._finish is not None:
            raise Exception("stream already finished")
        content = chunk.get("content")
        if content:
            self._text_parts.append(content)
            self._emit({"type": "text", "delta": content})
        for delta in chunk.get("toolCalls") or []:
            self._apply_tool_delta(delta)
        if chunk.get("finishReason"):
            self._end(chunk["finishReason"])

    @property
    def text(self) -> str:
        return "".join(self._text_parts)

    # ---------- L2 ----------

    def _apply_tool_delta(self, d: dict) -> None:
        index = d.get("index")
        if isinstance(index, bool) or not isinstance(index, (int, float)) or index != int(index) or index < 0:
            raise ValueError(f"bad tool call index: {index}")
        index = int(index)
        slot = self._slots.setdefault(index, {"index": index, "id": "", "name": "", "arguments": "", "started": False})
        if d.get("id"):
            if slot["id"] and slot["id"] != d["id"]:
                raise Exception(f"tool call id conflict at index {index}")
            slot["id"] = d["id"]
        if d.get("name"):
            slot["name"] += d["name"]
        if not slot["started"] and slot["id"] and slot["name"]:
            slot["started"] = True
            self._emit({"type": "tool_call_start", "index": index, "id": slot["id"], "name": slot["name"]})
        if d.get("arguments"):
            slot["arguments"] += d["arguments"]
            self._emit({"type": "tool_call_delta", "index": index, "delta": d["arguments"]})

    def tool_calls(self) -> List[dict]:
        return [
            {"index": s["index"], "id": s["id"], "name": s["name"], "arguments": s["arguments"]}
            for _, s in sorted(self._slots.items())
        ]

    def parsed_tool_calls(self) -> List[dict]:
        out = []
        for c in self.tool_calls():
            try:
                args = json.loads(c["arguments"] or "{}")
            except ValueError:
                raise Exception(f'invalid arguments for tool "{c["name"]}"') from None
            out.append({"id": c["id"], "name": c["name"], "args": args})
        return out

    # ---------- L3 ----------

    @property
    def finish_reason(self) -> Optional[str]:
        return self._finish

    def _end(self, reason: str) -> None:
        self._finish = reason
        for c in self.tool_calls():
            self._emit({"type": "tool_call_end", "index": c["index"]})
        self._emit({"type": "finish", "reason": reason})

    def result(self) -> dict:
        if self._finish is None:
            raise Exception("stream not finished")
        reason = self._finish
        calls = []
        for c in self.tool_calls():
            if not c["id"] or not c["name"]:
                calls.append({**c, "error": "missing id or name"})
                continue
            try:
                calls.append({**c, "args": json.loads(c["arguments"] or "{}")})
            except ValueError:
                calls.append({**c, "error": "arguments truncated" if reason == "length" else "invalid JSON arguments"})
        return {
            "role": "assistant",
            "content": self.text,
            "toolCalls": calls,
            "finishReason": reason,
            "complete": reason in ("stop", "tool_calls"),
        }
