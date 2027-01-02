# Approach
# L1: pick the first separator that occurs ('' always matches = split into characters),
#     split on it, drop empty pieces, and recurse with the separators after it. With no
#     separator left, hard-cut into max_size pieces.
# L2: merge_splits greedily joins pieces up to chunk_size and, after emitting a chunk, drops
#     pieces from the front until what remains fits the overlap and the next piece fits.
#     split_text merges runs of small pieces and recurses into oversized ones, in order.
# L3: segment_blocks walks lines to find fenced code, table runs and prose; prose goes
#     through RecursiveSplitter, code and tables are kept as single chunks.

DEFAULT_SEPARATORS = ['\n\n', '\n', ' ', '']


def _check_size(n, name: str) -> None:
    if not isinstance(n, int) or isinstance(n, bool) or n < 1:
        raise ValueError(f'{name} must be a positive integer')


def _pick_separator(text: str, separators: List[str]) -> Optional[Tuple[str, List[str]]]:
    for i, sep in enumerate(separators):
        if sep == '' or sep in text:
            return sep, separators[i + 1:]
    return None


def _split_on(text: str, sep: str) -> List[str]:
    parts = list(text) if sep == '' else text.split(sep)
    return [p for p in parts if p != '']


def split_recursive(text: str, max_size: int, separators: List[str] = DEFAULT_SEPARATORS) -> List[str]:  # L1
    _check_size(max_size, 'maxSize')

    def rec(t: str, seps: List[str]) -> List[str]:
        if t == '':
            return []
        if len(t) <= max_size:
            return [t]
        picked = _pick_separator(t, seps)
        if picked is None:
            return [t[i:i + max_size] for i in range(0, len(t), max_size)]
        sep, rest = picked
        return [piece for p in _split_on(t, sep) for piece in rec(p, rest)]

    return rec(text, separators)


def merge_splits(splits: List[str], separator: str, chunk_size: int, chunk_overlap: int) -> List[str]:  # L2
    sep_len = len(separator)
    docs: List[str] = []
    current: deque = deque()
    total = 0

    def emit() -> None:
        doc = separator.join(current).strip()
        if doc:
            docs.append(doc)

    for piece in splits:
        extra = lambda: len(piece) + (sep_len if current else 0)
        if total + extra() > chunk_size and current:
            emit()
            while total > chunk_overlap or (total + extra() > chunk_size and total > 0):
                total -= len(current[0]) + (sep_len if len(current) > 1 else 0)
                current.popleft()
        current.append(piece)
        total += len(piece) + (sep_len if len(current) > 1 else 0)
    emit()
    return docs


class RecursiveSplitter:  # L2
    def __init__(self, opts: dict):
        chunk_size = opts.get('chunkSize')
        _check_size(chunk_size, 'chunkSize')
        overlap = opts.get('chunkOverlap')
        overlap = 0 if overlap is None else overlap
        if not isinstance(overlap, int) or not 0 <= overlap < chunk_size:
            raise ValueError('chunkOverlap must be an integer in [0, chunkSize)')
        self.chunkSize = chunk_size
        self.chunkOverlap = overlap
        separators = opts.get('separators')
        self.separators = list(DEFAULT_SEPARATORS if separators is None else separators)

    def split_text(self, text: str) -> List[str]:
        return self._split(text, self.separators)

    def _split(self, text: str, seps: List[str]) -> List[str]:
        sep, rest = _pick_separator(text, seps) or ('', [])
        out: List[str] = []
        good: List[str] = []

        def flush() -> None:
            if good:
                out.extend(merge_splits(good, sep, self.chunkSize, self.chunkOverlap))
                good.clear()

        for piece in _split_on(text, sep):
            if len(piece) <= self.chunkSize:
                good.append(piece)
                continue
            flush()  # keep order: merge what we have before the big piece
            out.extend(self._split(piece, rest) if rest else [piece])
        flush()
        return out


def segment_blocks(text: str) -> List[dict]:  # L3
    lines = text.split('\n')
    blocks: List[dict] = []
    prose: List[str] = []

    def flush_prose() -> None:
        t = '\n'.join(prose)
        if t.strip():
            blocks.append({'kind': 'text', 'text': t})
        prose.clear()

    i = 0
    while i < len(lines):
        trimmed = lines[i].lstrip()
        if trimmed.startswith('```'):
            flush_prose()
            start = i
            i += 1
            while i < len(lines) and not lines[i].lstrip().startswith('```'):
                i += 1
            # i is the closing fence, or len(lines) when the fence never closes
            blocks.append({'kind': 'code', 'text': '\n'.join(lines[start:i + 1])})
        elif trimmed.startswith('|'):
            flush_prose()
            start = i
            while i + 1 < len(lines) and lines[i + 1].lstrip().startswith('|'):
                i += 1
            blocks.append({'kind': 'table', 'text': '\n'.join(lines[start:i + 1])})
        else:
            prose.append(lines[i])
        i += 1
    flush_prose()
    return blocks


def split_document(text: str, opts: Any) -> List[dict]:  # L3
    splitter = RecursiveSplitter(opts)
    base = opts.get('metadata') or {}
    out: List[dict] = []

    def push(t: str, kind: str) -> None:
        meta = dict(base, index=len(out), kind=kind, oversized=len(t) > splitter.chunkSize)
        out.append({'text': t, 'metadata': meta})

    for block in segment_blocks(text):
        if block['kind'] == 'text':
            for t in splitter.split_text(block['text']):
                push(t, 'text')
        else:
            push(block['text'], block['kind'])  # code and tables are never split
    return out
