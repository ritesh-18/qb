# Approach
# L1: line-oriented state machine: split each line at the first ':', strip one leading space,
#     collect data lines / event type, dispatch on a blank line.
# L2: buffer text across chunks and only consume complete lines (a trailing '\r' waits for a
#     possible '\n'); bytes go through an incremental UTF-8 decoder; strip a leading BOM;
#     data '[DONE]' triggers on_done and stops the parser.
# L3: track id (persists, NUL ignored) and numeric retry; reset_connection clears partial state.
#     SSEClient drives one parser over repeated connections, sleeping parser.retry between them
#     and giving up after max_retries consecutive connections that delivered no event.
import codecs


def _new_decoder():
    return codecs.getincrementaldecoder("utf-8")(errors="replace")


class SSEParser:
    def __init__(self, on_event: Callable[[dict], None], opts: dict = None):
        self._on_event = on_event
        self._on_done = (opts or {}).get("onDone")
        self._last_event_id: Optional[str] = None
        self._retry: Optional[int] = None
        self._done = False
        self.reset_connection()

    @property
    def last_event_id(self) -> Optional[str]:
        return self._last_event_id

    @property
    def retry(self) -> Optional[int]:
        return self._retry

    @property
    def done(self) -> bool:
        return self._done

    def push(self, chunk: Union[str, bytes, List[int]]) -> None:
        if self._done:
            return
        text = chunk if isinstance(chunk, str) else self._decoder.decode(bytes(chunk))
        if not self._started and text:
            self._started = True
            if text[0] == "\ufeff":
                text = text[1:]
        self._buf += text
        self._drain(at_end=False)

    def end(self) -> None:
        """End of stream: a final lone CR ends its line; an unfinished event is discarded."""
        if not self._done:
            self._buf += self._decoder.decode(b"", final=True)
            self._drain(at_end=True)
        self.reset_connection()

    def reset_connection(self) -> None:
        """Forget half-received data but keep last_event_id and retry."""
        self._buf = ""
        self._decoder = _new_decoder()
        self._started = False
        self._data_lines: List[str] = []
        self._has_data = False
        self._event_type = ""

    def _drain(self, at_end: bool) -> None:
        while not self._done:
            m = re.search(r"[\r\n]", self._buf)
            if m is None:
                return
            idx = m.start()
            nxt = idx + 1
            if self._buf[idx] == "\r":
                if idx == len(self._buf) - 1 and not at_end:
                    return  # might be the first half of CRLF; wait for more input
                if self._buf[idx + 1: idx + 2] == "\n":
                    nxt = idx + 2
            line, self._buf = self._buf[:idx], self._buf[nxt:]
            self._line(line)

    def _line(self, line: str) -> None:
        if line == "":
            self._dispatch()
            return
        if line.startswith(":"):
            return  # comment / keep-alive
        field, colon, value = line.partition(":")
        if colon and value.startswith(" "):
            value = value[1:]
        if field == "data":
            self._data_lines.append(value)
            self._has_data = True
        elif field == "event":
            self._event_type = value
        elif field == "id":
            if "\0" not in value:
                self._last_event_id = value
        elif field == "retry":
            if value and all(c in string.digits for c in value):
                self._retry = int(value)

    def _dispatch(self) -> None:
        event_type = self._event_type or "message"
        data = "\n".join(self._data_lines)
        has_data = self._has_data
        self._data_lines, self._has_data, self._event_type = [], False, ""
        if not has_data:
            return
        if data == "[DONE]":
            self._done = True
            if self._on_done is not None:
                self._on_done()
            return
        self._on_event({"type": event_type, "data": data, "id": self._last_event_id})


class SSEClient:
    def __init__(self, opts: dict):
        self._connect = opts["connect"]
        self._on_event = opts["onEvent"]
        self._sleep = opts["sleep"]
        max_retries = opts.get("maxRetries")
        default_retry = opts.get("defaultRetryMs")
        self._max_retries = 3 if max_retries is None else max_retries
        self._default_retry = 1000 if default_retry is None else default_retry

    async def run(self) -> dict:
        events = reconnects = failures = 0
        got_event = False

        def on_event(e: dict) -> None:
            nonlocal events, got_event
            events += 1
            got_event = True
            self._on_event(e)

        parser = SSEParser(on_event)
        while True:
            got_event = False
            try:
                async for chunk in self._connect(parser.last_event_id):
                    parser.push(chunk)
                    if parser.done:
                        break
            except Exception:
                pass  # a dropped connection is handled like an early close
            if parser.done:
                return {"events": events, "reconnects": reconnects}
            parser.reset_connection()
            failures = 1 if got_event else failures + 1
            if failures > self._max_retries:
                raise Exception(f"gave up after {self._max_retries} retries")
            delay = parser.retry if parser.retry is not None else self._default_retry
            await self._sleep(delay)
            reconnects += 1
