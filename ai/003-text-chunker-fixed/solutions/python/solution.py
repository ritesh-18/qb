# Approach
# L1: slide a window of `size` code points by `size - overlap`; stop once a window
#     reaches the end so no trailing chunk is pure overlap. (Python str indexes code points.)
# L2: find words with \S+, grow a chunk word by word while countTokens fits, then back the
#     next start up to the earliest word whose tail still fits in overlapTokens (always > i).
# L3: id = first 16 hex chars of sha256(docId \0 occurrence \0 text), where occurrence counts
#     earlier chunks with the same text. Offsets are reported in UTF-16 units, like JS.
import hashlib


def _check_int(value, lo: int, hi: float, name: str) -> None:
    if not isinstance(value, int) or isinstance(value, bool) or not lo <= value < hi:
        raise ValueError(f'{name} out of range')


def _utf16_len(s: str) -> int:
    return len(s.encode('utf-16-le')) // 2


def chunk_by_chars(text: str, size: int, overlap: int) -> List[str]:  # L1
    _check_int(size, 1, math.inf, 'size')
    _check_int(overlap, 0, size, 'overlap')
    step = size - overlap
    out = []
    for start in range(0, len(text), step):
        out.append(text[start:start + size])
        if start + size >= len(text):
            break  # this chunk reached the end; another would be pure overlap
    return out


def chunk_spans(text: str, opts: dict) -> List[dict]:  # L2, L3
    max_tokens, overlap_tokens = opts['maxTokens'], opts['overlapTokens']
    count_tokens = opts['countTokens']
    _check_int(max_tokens, 1, math.inf, 'maxTokens')
    _check_int(overlap_tokens, 0, max_tokens, 'overlapTokens')
    words = [(m.start(), m.end()) for m in re.finditer(r'\S+', text)]

    def piece(i: int, j: int) -> str:  # words i..j inclusive, original whitespace kept
        return text[words[i][0]:words[j][1]]

    out = []
    i = 0
    while i < len(words):
        j = i
        while j + 1 < len(words) and count_tokens(piece(i, j + 1)) <= max_tokens:
            j += 1
        start, end = words[i][0], words[j][1]
        out.append({'text': piece(i, j),
                    'start': _utf16_len(text[:start]),
                    'end': _utf16_len(text[:end])})
        if j == len(words) - 1:
            break
        k = j + 1
        while k - 1 > i and count_tokens(piece(k - 1, j)) <= overlap_tokens:
            k -= 1
        i = k
    return out


def chunk_by_tokens(text: str, opts: dict) -> List[str]:  # L2
    return [s['text'] for s in chunk_spans(text, opts)]


def chunk_id(doc_id: str, text: str, occurrence: int) -> str:  # L3
    return hashlib.sha256(f'{doc_id}\0{occurrence}\0{text}'.encode('utf-8')).hexdigest()[:16]


def chunk_document(doc_id: str, text: str, opts: dict) -> List[dict]:  # L3
    seen: Dict[str, int] = defaultdict(int)
    chunks = []
    for index, span in enumerate(chunk_spans(text, opts)):
        occurrence = seen[span['text']]
        seen[span['text']] += 1
        chunks.append({
            'id': chunk_id(doc_id, span['text'], occurrence),
            'docId': doc_id,
            'index': index,
            'text': span['text'],
            'start': span['start'],
            'end': span['end'],
            'tokenCount': opts['countTokens'](span['text']),
        })
    return chunks


def chunks_for_range(chunks: List[dict], start: int, end: int) -> List[str]:  # L3
    if end < start:
        raise ValueError('end must be >= start')
    return [c['id'] for c in chunks if c['start'] < end and start < c['end']]
