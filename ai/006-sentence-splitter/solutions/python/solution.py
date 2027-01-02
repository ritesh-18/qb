# Approach
# L1: scan characters; at a terminator, take the whole run (?!, ...) and cut there when the
#     run is followed by whitespace or the end. Trim and drop empty sentences.
# L2: after the run, absorb closing quotes/brackets, then refuse the cut for glued text
#     (3.50), abbreviations, single-letter initials, or a lowercase next word.
# L3: danda and CJK terminators always cut, even without a following space. Offsets are
#     converted from Python code-point indexes to UTF-16 indexes, like JS string slicing.
import unicodedata

DEFAULT_ABBREVIATIONS = [
    'mr.', 'mrs.', 'ms.', 'dr.', 'prof.', 'sr.', 'jr.', 'st.', 'vs.', 'e.g.', 'i.e.', 'inc.', 'ltd.', 'co.', 'fig.',
]

_LATIN_END = set('.!?…')
# These end a sentence even with no space after them (CJK has no spaces; danda is often glued).
_SPACELESS_END = set('।॥。！？')
_CLOSERS = set('"\'”’)]»')
_OPENERS = '("\'“‘['


def _char(text: str, i: int) -> str:
    return text[i] if 0 <= i < len(text) else ''


def _is_end(ch: str) -> bool:
    return bool(ch) and (ch in _LATIN_END or ch in _SPACELESS_END)


def _is_space(ch: str) -> bool:
    return ch.isspace() if ch else False


class SentenceSplitter:  # L1, L2, L3
    def __init__(self, opts: dict = None):
        opts = opts or {}
        abbreviations = opts.get('abbreviations')
        if abbreviations is None:
            abbreviations = DEFAULT_ABBREVIATIONS
        self._abbreviations = {a.lower() for a in abbreviations}

    def split(self, text: str) -> List[str]:
        return [s['text'] for s in self.split_with_offsets(text)]

    def split_with_offsets(self, text: str) -> List[dict]:
        # utf16[i] = UTF-16 offset of code point i, so offsets match JS string indexes.
        utf16 = [0]
        for ch in text:
            utf16.append(utf16[-1] + (2 if ord(ch) > 0xFFFF else 1))
        out: List[dict] = []

        def emit(frm: int, to: int) -> None:
            while frm < to and text[frm].isspace():
                frm += 1
            while to > frm and text[to - 1].isspace():
                to -= 1
            if to > frm:
                out.append({'text': text[frm:to], 'start': utf16[frm], 'end': utf16[to]})

        start = 0
        i = 0
        while i < len(text):
            if not _is_end(text[i]):
                i += 1
                continue
            run_start = i
            end = i + 1
            while _is_end(_char(text, end)):
                end += 1
            run = text[run_start:end]
            while _char(text, end) in _CLOSERS:
                end += 1
            i = end
            spaceless = any(c in _SPACELESS_END for c in run)
            if spaceless or self._latin_boundary(text, start, run_start, run, end):
                emit(start, end)
                start = end
        emit(start, len(text))
        return out

    def _latin_boundary(self, text: str, sent_start: int, run_start: int, run: str, end: int) -> bool:
        # "3.14", "example.com", "e.g.,": the run must be followed by whitespace or the end.
        if end < len(text) and not text[end].isspace():
            return False
        if run == '.':
            before = text[sent_start:run_start]
            m = re.search(r'(\S+)$', before)
            word = m.group(1).lstrip(_OPENERS) if m else ''
            if word.lower() + '.' in self._abbreviations:
                return False
            if len(word) == 1 and unicodedata.category(word) == 'Lu':
                return False  # an initial, as in "J. K. Rowling"
        # "Wait... what?": a sentence doesn't start with a lowercase letter.
        j = end
        while _is_space(_char(text, j)):
            j += 1
        if j < len(text) and unicodedata.category(text[j]) == 'Ll':
            return False
        return True


def split_sentences(text: str) -> List[str]:  # L1, L2, L3
    return SentenceSplitter().split(text)
