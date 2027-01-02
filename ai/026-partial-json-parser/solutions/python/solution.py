# Approach
# L1: scan characters tracking depth, in-string and escape state; when depth returns to 0 the
#     buffered slice is a complete value, handed to json.loads.
# L2: a recursive-descent parser that tolerates end of input anywhere: open containers and
#     strings are closed, a key without a value is dropped, numbers keep their longest valid
#     prefix, partial literals/escapes are dropped. Impossible input raises SyntaxError.
# L3: re-parse the whole buffer on each push with a completion callback; completions form a
#     prefix-stable sequence, so only the new tail is emitted.
import json

_NONE = object()  # "no usable value before end of input"
_ESCAPES = {'"': '"', "\\": "\\", "/": "/", "b": "\b", "f": "\f", "n": "\n", "r": "\r", "t": "\t"}
_LITERALS = [("true", True), ("false", False), ("null", None)]
_NUM_CONSUME = re.compile(r"-?\d*(\.\d*)?([eE][+-]?\d*)?")
_NUM_VALID = re.compile(r"-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?")
_HEX4 = re.compile(r"[0-9a-fA-F]{4}")


class JsonStreamSplitter:
    def __init__(self):
        self._buf = ""
        self._depth = 0
        self._in_string = False
        self._escaped = False
        self._start = 0    # where the current value starts in the buffer
        self._scanned = 0  # how far the buffer has been scanned

    def push(self, chunk: str) -> List[Any]:
        self._buf += chunk
        out = []
        i = self._scanned
        while i < len(self._buf):
            c = self._buf[i]
            if self._in_string:
                if self._escaped:
                    self._escaped = False
                elif c == "\\":
                    self._escaped = True
                elif c == '"':
                    self._in_string = False
            elif self._depth == 0 and c.isspace():
                pass
            else:
                if self._depth == 0:
                    if c not in "{[":
                        raise SyntaxError(f"unexpected {c!r} between values")
                    self._start = i
                if c == '"':
                    self._in_string = True
                elif c in "{[":
                    self._depth += 1
                elif c in "}]":
                    self._depth -= 1
                    if self._depth == 0:
                        out.append(json.loads(self._buf[self._start: i + 1]))
                        self._buf = self._buf[i + 1:]
                        self._start = 0
                        i = 0
                        continue
            i += 1
        self._scanned = len(self._buf)
        return out

    @property
    def pending(self) -> bool:
        return self._buf.strip() != ""

    def end(self) -> None:
        if self.pending:
            raise SyntaxError("stream ended inside an incomplete JSON value")


class _PartialParser:
    def __init__(self, s: str, on_complete: Optional[Callable[[list, Any], None]] = None):
        self.s = s
        self.i = 0
        self.on_complete = on_complete

    def parse(self) -> Any:
        v = self._value([])
        self._ws()
        if self.i < len(self.s):
            raise SyntaxError(f"unexpected data at position {self.i}")
        return None if v is _NONE else v

    def _ws(self) -> None:
        while self.i < len(self.s) and self.s[self.i].isspace():
            self.i += 1

    def _done(self, path: list, value: Any) -> None:
        if self.on_complete is not None:
            self.on_complete(path, value)

    def _value(self, path: list) -> Any:
        self._ws()
        if self.i >= len(self.s):
            return _NONE
        c = self.s[self.i]
        if c == "{":
            return self._object(path)
        if c == "[":
            return self._array(path)
        if c == '"':
            value, closed = self._string()
            if closed:
                self._done(path, value)
            return value
        if c == "-" or c.isdigit():
            return self._number(path)
        return self._literal(path)

    def _object(self, path: list) -> Any:
        self.i += 1
        obj: Dict[str, Any] = {}
        while True:
            self._ws()
            if self.i >= len(self.s):
                return obj
            c = self.s[self.i]
            if c == "}":
                self.i += 1
                self._done(path, obj)
                return obj
            if c == ",":
                self.i += 1
                continue
            if c != '"':
                raise SyntaxError(f"expected key at position {self.i}")
            key, closed = self._string()
            if not closed:
                return obj  # half a key is useless
            self._ws()
            if self.i >= len(self.s):
                return obj
            if self.s[self.i] != ":":
                raise SyntaxError(f"expected ':' at position {self.i}")
            self.i += 1
            v = self._value(path + [key])
            if v is _NONE:
                return obj
            obj[key] = v

    def _array(self, path: list) -> Any:
        self.i += 1
        arr: List[Any] = []
        while True:
            self._ws()
            if self.i >= len(self.s):
                return arr
            c = self.s[self.i]
            if c == "]":
                self.i += 1
                self._done(path, arr)
                return arr
            if c == ",":
                self.i += 1
                continue
            v = self._value(path + [len(arr)])
            if v is _NONE:
                return arr
            arr.append(v)

    def _string(self) -> Tuple[str, bool]:
        self.i += 1  # opening quote
        out = []
        s = self.s
        while self.i < len(s):
            c = s[self.i]
            if c == '"':
                self.i += 1
                return "".join(out), True
            if c != "\\":
                out.append(c)
                self.i += 1
                continue
            if self.i + 1 >= len(s):  # dangling backslash: drop it
                self.i = len(s)
                break
            e = s[self.i + 1]
            if e == "u":
                hex4 = s[self.i + 2: self.i + 6]
                if len(hex4) < 4:  # partial \u escape: drop it
                    self.i = len(s)
                    break
                if not _HEX4.fullmatch(hex4):
                    raise SyntaxError(f"bad unicode escape at {self.i}")
                out.append(chr(int(hex4, 16)))
                self.i += 6
                continue
            if e not in _ESCAPES:
                raise SyntaxError(f"bad escape \\{e} at {self.i}")
            out.append(_ESCAPES[e])
            self.i += 2
        return "".join(out), False

    def _number(self, path: list) -> Any:
        consumed = _NUM_CONSUME.match(self.s, self.i).group(0)
        self.i += len(consumed)
        m = _NUM_VALID.match(consumed)
        valid = m.group(0) if m else ""
        if self.i < len(self.s):
            if valid != consumed:
                raise SyntaxError(f"bad number {consumed!r}")
            n = json.loads(consumed)
            self._done(path, n)  # a following character proves the number is finished
            return n
        # At end of input "12" might still become "123": usable, but not complete.
        return json.loads(valid) if valid else _NONE

    def _literal(self, path: list) -> Any:
        rest = self.s[self.i:]
        for word, value in _LITERALS:
            if rest.startswith(word):
                self.i += len(word)
                self._done(path, value)
                return value
            if len(rest) < len(word) and word.startswith(rest):
                self.i = len(self.s)
                return _NONE  # e.g. "tr": drop it
        raise SyntaxError(f"unexpected {rest[0]!r} at position {self.i}")


def parse_partial_json(text: str) -> Any:
    return _PartialParser(text).parse()


class PartialJsonStream:
    def __init__(self, on_update: Callable[[dict], None]):
        self._on_update = on_update
        self._buf = ""
        self._emitted = 0

    def push(self, chunk: str) -> None:
        self._buf += chunk
        completed: List[dict] = []
        _PartialParser(self._buf, lambda path, value: completed.append({"path": path, "value": value})).parse()
        # New completions only ever appear at the end of the sequence.
        for update in completed[self._emitted:]:
            self._on_update(update)
        self._emitted = len(completed)

    def snapshot(self) -> Any:
        return parse_partial_json(self._buf)
