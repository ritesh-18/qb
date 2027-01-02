# Approach
# L1: scan lines, toggling a flag on code fences; outside fences a heading regex starts a
#     new section. A stack of (level, text) gives the path: pop levels >= the new one.
# L2: split each section's content into paragraphs, pack them greedily up to max_chars, and
#     cut oversized paragraphs at the last space (or hard-cut). Chunks never cross sections.
# L3: GitHub-style slugs (keep letters/marks/numbers/space/_/-) with -1, -2 suffixes for
#     repeats, a TOC of all headings, and breadcrumb / embed text / link per chunk.
import unicodedata

# "## Title ##" -> level 2, "Title". Closing #s must follow a space, so "C#" stays intact.
_HEADING = re.compile(r'^(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$')
_FENCE = re.compile(r'^\s*(```|~~~)')


def split_by_headings(md: str) -> List[dict]:  # L1
    sections: List[dict] = []
    stack: List[Tuple[int, str]] = []
    current = {'heading': None, 'level': 0, 'path': []}
    lines: List[str] = []
    in_fence = False

    def flush() -> None:
        content = '\n'.join(lines).strip()
        # The preamble is kept only with content; real sections are always kept.
        if current['heading'] is not None or content:
            sections.append(dict(current, content=content))
        lines.clear()

    for line in re.split(r'\r?\n', md):
        if _FENCE.match(line):
            in_fence = not in_fence
        m = None if in_fence else _HEADING.match(line)
        if not m:
            lines.append(line)
            continue
        flush()
        level, text = len(m.group(1)), m.group(2).strip()
        while stack and stack[-1][0] >= level:
            stack.pop()
        stack.append((level, text))
        current = {'heading': text, 'level': level, 'path': [t for _, t in stack]}
    flush()
    return sections


def _split_long(p: str, max_chars: int) -> List[str]:
    out = []
    rest = p
    while len(rest) > max_chars:
        cut = rest.rfind(' ', 0, max_chars + 1)  # last space at or before max_chars
        if cut <= 0:
            cut = max_chars
        out.append(rest[:cut].strip())
        rest = rest[cut:].strip()
    if rest:
        out.append(rest)
    return out


def split_content(content: str, max_chars: int) -> List[str]:  # L2
    paragraphs = [p.strip() for p in re.split(r'\n\s*\n', content)]
    out: List[str] = []
    cur = ''
    for p in filter(None, paragraphs):
        if len(p) > max_chars:
            if cur:
                out.append(cur)
                cur = ''
            out.extend(_split_long(p, max_chars))
        elif not cur:
            cur = p
        elif len(cur) + 2 + len(p) <= max_chars:
            cur += '\n\n' + p
        else:
            out.append(cur)
            cur = p
    if cur:
        out.append(cur)
    return out


def _check_max(max_chars) -> None:
    if not isinstance(max_chars, int) or isinstance(max_chars, bool) or max_chars < 1:
        raise ValueError('maxChars must be a positive integer')


def chunk_markdown(md: str, opts: dict) -> List[dict]:  # L2
    _check_max(opts.get('maxChars'))
    out = []
    for s in split_by_headings(md):
        parts = split_content(s['content'], opts['maxChars'])
        for i, text in enumerate(parts):
            out.append({'heading': s['heading'], 'level': s['level'], 'path': s['path'],
                        'text': text, 'part': i + 1, 'totalParts': len(parts)})
    return out


def slugify(text: str) -> str:  # L3
    kept = (ch for ch in text.lower()
            if ch in ' _-' or unicodedata.category(ch)[0] in 'LMN')
    return ''.join(kept).replace(' ', '-')


def build_index(md: str, opts: dict) -> dict:  # L3
    _check_max(opts.get('maxChars'))
    sections = split_by_headings(md)
    title = opts.get('title')
    if title is None:
        title = next((s['heading'] for s in sections if s['level'] == 1), 'Untitled')
    url = opts.get('url') or ''

    used: Dict[str, int] = defaultdict(int)
    toc, chunks = [], []
    for s in sections:
        anchor = ''
        if s['heading'] is not None:
            base = slugify(s['heading'])
            n = used[base]
            used[base] += 1
            anchor = base if n == 0 else f'{base}-{n}'
            toc.append({'level': s['level'], 'text': s['heading'], 'anchor': anchor})
        crumbs = s['path'] if s['path'][:1] == [title] else [title] + s['path']
        breadcrumb = ' > '.join(crumbs)
        link = f'{url}#{anchor}' if anchor else url
        parts = split_content(s['content'], opts['maxChars'])
        for i, text in enumerate(parts):
            chunks.append({
                'heading': s['heading'], 'level': s['level'], 'path': s['path'], 'text': text,
                'part': i + 1, 'totalParts': len(parts), 'anchor': anchor, 'link': link,
                'breadcrumb': breadcrumb, 'embedText': f'{breadcrumb}\n\n{text}',
            })
    return {'title': title, 'toc': toc, 'chunks': chunks}
