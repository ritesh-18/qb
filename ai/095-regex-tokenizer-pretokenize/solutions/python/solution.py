# L1: one regex with ordered alternatives: optional leading space + letters | digits | other
#     symbols, then whitespace runs that leave their last space for the following word.
#     classify() looks at the first non-space character's Unicode category.
# L2: the GPT-2 style pattern: contractions first (case-insensitive), then Unicode letters with
#     combining marks, numbers, and other symbols. Python's re has no \p{L}, so the letter,
#     mark and number classes are built once from unicodedata as code point ranges.
# L3: greedy longest-match against the vocab (ids from 256), UTF-8 byte fallback per code
#     point, and a FIFO cache of chunk -> ids. decode joins all bytes, then decodes once.
import unicodedata

# JavaScript's \s, spelled out so Python matches the same characters.
_WS = '\\t\\n\\v\\f\\r \\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff'
_WS_CHARS = '\t\n\v\f\r \u00a0\u1680\u2028\u2029\u202f\u205f\u3000\ufeff' + ''.join(
    chr(c) for c in range(0x2000, 0x200B))


def _category_class(major):
    """Regex class body (no brackets) matching every code point whose category starts with `major`."""
    parts, start, prev = [], None, None
    for cp in range(0x110000):
        if unicodedata.category(chr(cp))[0] in major:
            if start is None:
                start = cp
            prev = cp
        elif start is not None:
            parts.append(f'\\U{start:08x}' if start == prev else f'\\U{start:08x}-\\U{prev:08x}')
            start = None
    return ''.join(parts)


_LETTERS_MARKS = _category_class('LM')
_NUMBERS = _category_class('N')

_BASIC = re.compile(rf' ?[A-Za-z]+| ?[0-9]+| ?[^{_WS}A-Za-z0-9]+|[{_WS}]+(?![^{_WS}])|[{_WS}]+')
_GPT = re.compile(
    rf"'(?i:s|t|re|ve|m|ll|d)"
    rf"| ?[{_LETTERS_MARKS}]+"
    rf"| ?[{_NUMBERS}]+"
    rf"| ?[^{_WS}{_LETTERS_MARKS}{_NUMBERS}]+"
    rf"|[{_WS}]+(?![^{_WS}])"
    rf"|[{_WS}]+"
)


# ---------- L1 ----------

def split_basic(text):
    return _BASIC.findall(text)


def classify(chunk):
    if chunk == '':
        raise ValueError('empty chunk')
    body = chunk.lstrip(_WS_CHARS)
    if body == '':
        return 'space'
    category = unicodedata.category(body[0])[0]
    if category == 'L':
        return 'word'
    if category == 'N':
        return 'number'
    return 'punct'


# ---------- L2 ----------

def split_gpt(text):
    return _GPT.findall(text)


# ---------- L3 ----------

class ChunkEncoder:
    def __init__(self, vocab, opts=None):
        cache_size = (opts or {}).get('cacheSize')
        cache_size = 10_000 if cache_size is None else cache_size
        if isinstance(cache_size, bool) or not isinstance(cache_size, (int, float)) \
                or not float(cache_size).is_integer() or cache_size < 1:
            raise ValueError('cacheSize must be a positive integer')
        self._ids = {}
        for i, s in enumerate(vocab):
            if s == '':
                raise ValueError('vocab entries must be non-empty')
            if s in self._ids:
                raise ValueError(f'duplicate vocab entry: {s}')
            self._ids[s] = 256 + i
        self._strings = list(vocab)
        self._max_len = max((len(s) for s in vocab), default=0)
        self._cache_size = int(cache_size)
        self._cache = {}  # insertion-ordered, so the first key is the oldest
        self._hits = 0
        self._misses = 0

    def encode_chunk(self, chunk):
        out, i = [], 0
        while i < len(chunk):
            for length in range(min(self._max_len, len(chunk) - i), 0, -1):
                token = self._ids.get(chunk[i:i + length])
                if token is not None:
                    out.append(token)
                    i += length
                    break
            else:
                out.extend(chunk[i].encode('utf-8'))  # no vocab match: fall back to raw bytes
                i += 1
        return out

    def encode(self, text):
        out = []
        for chunk in split_gpt(text):
            ids = self._cache.get(chunk)
            if ids is not None:
                self._hits += 1
            else:
                self._misses += 1
                ids = self.encode_chunk(chunk)
                self._cache[chunk] = ids
                if len(self._cache) > self._cache_size:
                    del self._cache[next(iter(self._cache))]
            out.extend(ids)
        return out

    def count(self, text):
        return len(self.encode(text))

    def decode(self, ids):
        data = bytearray()
        for token in ids:
            if isinstance(token, float) and token.is_integer():
                token = int(token)
            if isinstance(token, int) and 0 <= token < 256:
                data.append(token)
            elif isinstance(token, int) and 256 <= token < 256 + len(self._strings):
                data.extend(self._strings[token - 256].encode('utf-8'))
            else:
                raise ValueError(f'unknown token id {token}')
        return data.decode('utf-8', errors='replace')

    def cache_stats(self):
        return {'hits': self._hits, 'misses': self._misses, 'size': len(self._cache)}
