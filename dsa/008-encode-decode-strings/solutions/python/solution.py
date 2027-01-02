# L1/L2: '<length>#<body>' per string; decode reads the length, then slices the body by
#        length (never scanning it for '#') -- O(n) both ways.
# L3: a two-state machine (reading a length / reading a body) that handles each input unit once.
#
# Lengths are UTF-16 code units (the format's definition: '😀' has length 2), so we work on
# the UTF-16 encoding of the text. 'surrogatepass' lets half of a surrogate pair through
# when a chunk boundary splits one.

_DIGIT_0, _DIGIT_9, _HASH = 48, 57, 35


def _utf16(s: str) -> bytes:
    return s.encode("utf-16-le", "surrogatepass")


def _text(b: bytes) -> str:
    return b.decode("utf-16-le", "surrogatepass")


def encode(strs: List[str]) -> str:
    return "".join(f"{len(_utf16(s)) // 2}#{s}" for s in strs)


def decode(encoded: str) -> List[str]:
    data = _utf16(encoded)
    units = memoryview(data).cast("H")  # one int per UTF-16 code unit
    n = len(units)
    out = []
    i = 0
    while i < n:
        start = i
        length = 0
        while i < n and _DIGIT_0 <= units[i] <= _DIGIT_9:
            length = length * 10 + units[i] - _DIGIT_0
            i += 1
        if i == start:
            raise SyntaxError(f"expected a length at position {i}")
        if i >= n or units[i] != _HASH:
            raise SyntaxError(f"expected '#' at position {i}")
        i += 1
        if i + length > n:
            raise SyntaxError(f"length {length} runs past the end of the input")
        out.append(_text(data[2 * i: 2 * (i + length)]))
        i += length
    return out


class StreamDecoder:
    def __init__(self):
        self._reset()

    def _reset(self) -> None:
        self.in_body = False
        self.len_digits = 0
        self.length = 0
        self.remaining = 0
        self.parts = []  # raw UTF-16 bytes of the current body

    def push(self, chunk: str) -> List[str]:
        data = _utf16(chunk)
        units = memoryview(data).cast("H")
        out = []
        i, n = 0, len(units)
        while i < n:
            if not self.in_body:
                u = units[i]
                if _DIGIT_0 <= u <= _DIGIT_9:
                    self.length = self.length * 10 + u - _DIGIT_0
                    self.len_digits += 1
                elif u == _HASH and self.len_digits > 0:
                    self.in_body = True
                    self.remaining = self.length
                    if self.remaining == 0:
                        self._finish(out)
                else:
                    raise SyntaxError(f"unexpected {chr(u)!r} while reading a length")
                i += 1
            else:
                take = min(self.remaining, n - i)
                self.parts.append(data[2 * i: 2 * (i + take)])
                self.remaining -= take
                i += take
                if self.remaining == 0:
                    self._finish(out)
        return out

    def end(self) -> None:
        if self.in_body or self.len_digits > 0:
            raise SyntaxError("stream ended in the middle of an item")

    def _finish(self, out: List[str]) -> None:
        out.append(_text(b"".join(self.parts)))  # rejoins surrogate pairs split across chunks
        self._reset()
