# Approach
# L1: per line: NFKC, drop zero-width space / word joiner / BOM (keep ZWJ, ZWNJ), collapse
#     horizontal whitespace, trim. For text: unify line endings and keep at most one blank line.
# L2: each page's edge zone is its first and last N non-blank lines. Keys ignore case and
#     digits; a key seen in the edge zone of enough pages is boilerplate and is removed there only.
# L3: trigram Jaccard against earlier kept lines drops near-duplicates; code fences are never
#     touched. normalize_document chains strip -> normalize -> dedupe -> collapse blank lines.
import unicodedata

_FENCE = re.compile(r'^\s*(```|~~~)')


def normalize_line(line: str) -> str:  # L1
    line = unicodedata.normalize('NFKC', line)
    line = re.sub('[\u200B\u2060\uFEFF]', '', line)  # NOT ZWJ/ZWNJ: they carry meaning
    return re.sub(r'[^\S\n]+', ' ', line).strip()


def _unify_newlines(text: str) -> str:
    return re.sub(r'\r\n?', '\n', text)


def normalize_text(text: str) -> str:  # L1
    joined = '\n'.join(normalize_line(l) for l in _unify_newlines(text).split('\n'))
    return re.sub(r'\n{3,}', '\n\n', joined).strip()


def _boiler_key(line: str) -> str:
    """Lines that differ only by numbers ("Page 3 of 10") share a key."""
    return re.sub(r'[0-9]+', '#', normalize_line(line).lower())


def _edge_indexes(lines: List[str], n: int) -> Set[int]:
    non_blank = [i for i, l in enumerate(lines) if l.strip()]
    return set(non_blank[:n]) | set(non_blank[-n:])


def strip_boilerplate(pages: List[str], opts: dict = None) -> List[str]:  # L2
    opts = opts or {}
    edge_lines = opts.get('edgeLines')
    edge_lines = 3 if edge_lines is None else edge_lines
    min_fraction = opts.get('minFraction')
    min_fraction = 0.5 if min_fraction is None else min_fraction
    if not isinstance(edge_lines, int) or edge_lines < 1:
        raise ValueError('edgeLines must be a positive integer')
    if not 0 < min_fraction <= 1:
        raise ValueError('minFraction must be in (0, 1]')
    if len(pages) < 2:
        return list(pages)

    split = [_unify_newlines(p).split('\n') for p in pages]
    edges = [_edge_indexes(lines, edge_lines) for lines in split]
    page_count: Counter = Counter()
    for lines, edge in zip(split, edges):
        page_count.update({_boiler_key(lines[i]) for i in edge})  # each page counts once
    needed = max(2, math.ceil(min_fraction * len(pages)))

    return [
        '\n'.join(line for i, line in enumerate(lines)
                  if not (i in edge and page_count[_boiler_key(line)] >= needed)).strip()
        for lines, edge in zip(split, edges)
    ]


def _trigrams(s: str) -> Set[str]:
    t = re.sub(r'\s+', ' ', s.lower())
    return {t[i:i + 3] for i in range(len(t) - 2)}


def jaccard(a: Set[str], b: Set[str]) -> float:  # L3
    if not a and not b:
        return 1
    inter = len(a & b)
    return inter / (len(a) + len(b) - inter)


def dedupe_lines(text: str, opts: dict = None) -> str:  # L3
    opts = opts or {}
    threshold = opts.get('threshold')
    threshold = 0.9 if threshold is None else threshold
    min_length = opts.get('minLength')
    min_length = 10 if min_length is None else min_length
    if not 0 < threshold <= 1:
        raise ValueError('threshold must be in (0, 1]')
    kept: List[Set[str]] = []
    out: List[str] = []
    in_fence = False
    for line in text.split('\n'):
        if _FENCE.match(line):
            in_fence = not in_fence
            out.append(line)
            continue
        trimmed = line.strip()
        if in_fence or len(trimmed) < min_length:
            out.append(line)  # code, blanks and short lines are always kept
            continue
        grams = _trigrams(trimmed)
        if any(jaccard(k, grams) >= threshold for k in kept):
            continue  # near-duplicate of an earlier line
        kept.append(grams)
        out.append(line)
    return '\n'.join(out)


def _collapse_blank_lines(lines: List[str]) -> List[str]:
    out: List[str] = []
    in_fence = False
    for line in lines:
        if _FENCE.match(line):
            in_fence = not in_fence
        if not in_fence and line == '' and out and out[-1] == '':
            continue
        out.append(line)
    return out


def normalize_document(pages: List[str], opts: Any = None) -> str:  # L3
    opts = opts or {}
    joined = _unify_newlines('\n\n'.join(strip_boilerplate(pages, opts)))
    lines = []
    in_fence = False
    for line in joined.split('\n'):
        if _FENCE.match(line):
            in_fence = not in_fence
            lines.append(line.strip())
        else:
            lines.append(line if in_fence else normalize_line(line))  # code keeps its whitespace
    deduped = dedupe_lines('\n'.join(lines), opts).split('\n')
    return '\n'.join(_collapse_blank_lines(deduped)).strip()
