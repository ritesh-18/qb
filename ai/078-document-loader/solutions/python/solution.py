# Document loaders that turn raw text, markdown, HTML and PDF pages into {id, text, metadata} docs.
# L1: normalize line endings / trailing spaces / blank runs; front matter is parsed line by line
#     between "---" fences into typed values (bool, number, [list], quoted string); a markdown doc
#     falls back to its first "# " heading for the title.
# L2: HTML to text with ordered regex passes: drop comments and script/style/head, collapse source
#     whitespace, rewrite links as "text (href)", headings as markdown, block tags / <li> / <br> as
#     line breaks, strip remaining tags, then decode entities in a single pass.
# L3: sort pages, drop a first/last line repeated on every page (digits ignored, needs >= 3 pages),
#     re-join hyphenated words, join pages with blank lines while recording each page's span;
#     page_at walks the spans to map a character offset back to its page.

NAMED_ENTITIES = {'amp': '&', 'lt': '<', 'gt': '>', 'quot': '"', 'apos': "'", 'nbsp': ' '}
BLOCK_TAGS = 'p|div|section|article|header|footer|nav|main|aside|ul|ol|table|tr|blockquote|pre|figure'


# ---------- L1 ----------

def normalize_text(s: str) -> str:
    s = re.sub(r'\r\n?', '\n', s)
    s = re.sub(r'[ \t]+$', '', s, flags=re.M)
    s = re.sub(r'\n{3,}', '\n\n', s)
    return s.strip()


def load_text(id: str, raw: str) -> dict:
    return {'id': id, 'text': normalize_text(raw), 'metadata': {'type': 'text'}}


def _unquote(s: str) -> str:
    m = re.fullmatch(r'([\'"])(.*)\1', s)
    return m.group(2) if m else s


def _parse_value(raw: str) -> Any:
    v = raw.strip()
    if v in ('true', 'false'):
        return v == 'true'
    if re.fullmatch(r'-?[0-9]+', v):
        return int(v)
    if re.fullmatch(r'-?[0-9]+\.[0-9]+', v):
        return float(v)
    if v.startswith('[') and v.endswith(']'):
        inner = v[1:-1].strip()
        return [_unquote(x.strip()) for x in inner.split(',')] if inner else []
    return _unquote(v)


def parse_front_matter(raw: str) -> dict:
    src = re.sub(r'\r\n?', '\n', raw)
    if not src.startswith('---\n'):
        return {'data': {}, 'body': src}
    lines = src.split('\n')
    try:
        close = lines.index('---', 1)
    except ValueError:
        raise RuntimeError('unclosed front matter') from None
    data = {}
    for line in lines[1:close]:
        if not line.strip() or line.lstrip().startswith('#'):
            continue
        key, colon, value = line.partition(':')
        if not colon or not key:
            raise RuntimeError(f'bad front matter line: {line}')
        data[key.strip()] = _parse_value(value)
    return {'data': data, 'body': '\n'.join(lines[close + 1:])}


def load_markdown(id: str, raw: str) -> dict:
    fm = parse_front_matter(raw)
    text = normalize_text(fm['body'])
    metadata = {**fm['data'], 'type': 'markdown'}
    if 'title' not in metadata:
        h1 = re.search(r'^# +(.+)$', text, flags=re.M)
        if h1:
            metadata['title'] = h1.group(1).strip()
    return {'id': id, 'text': text, 'metadata': metadata}


# ---------- L2 ----------

def decode_entities(s: str) -> str:
    """One pass, so '&amp;lt;' becomes '&lt;' and not '<'."""
    def decode(m: 're.Match') -> str:
        body = m.group(1)
        if body[0] == '#':
            code = int(body[2:], 16) if body[1] in 'xX' else int(body[1:])
            return chr(code) if code <= 0x10FFFF else m.group(0)
        return NAMED_ENTITIES.get(body.lower(), m.group(0))

    return re.sub(r'&(#x[0-9a-f]+|#[0-9]+|[a-z]+);', decode, s, flags=re.I)


def _strip_tags(s: str) -> str:
    return re.sub(r'<[^>]*>', '', s)


def _link(m: 're.Match') -> str:
    href, text = m.group(2), _strip_tags(m.group(3)).strip()
    if href.startswith('#') or href.lower().startswith('javascript:'):
        return text
    if not text or text == href:
        return href
    return f'{text} ({href})'


def _heading(m: 're.Match') -> str:
    return f"\n\n{'#' * int(m.group(1))} {_strip_tags(m.group(2)).strip()}\n\n"


def html_to_text(html: str) -> str:
    s = re.sub(r'<!--.*?-->', '', html, flags=re.S)
    s = re.sub(r'<(script|style|head|noscript|template)\b[^>]*>.*?</\1\s*>', '', s, flags=re.S | re.I)
    s = re.sub(r'\s+', ' ', s)  # source newlines are just spaces in HTML
    s = re.sub(r'<a\b[^>]*?href\s*=\s*(["\'])(.*?)\1[^>]*>(.*?)</a\s*>', _link, s, flags=re.S | re.I)
    s = re.sub(r'<h([1-6])\b[^>]*>(.*?)</h\1\s*>', _heading, s, flags=re.S | re.I)
    s = re.sub(r'<br\s*/?>', '\n', s, flags=re.I)
    s = re.sub(r'<li\b[^>]*>', '\n- ', s, flags=re.I)
    s = re.sub(rf'</?(?:{BLOCK_TAGS})\b[^>]*>', '\n', s, flags=re.I)
    s = re.sub(r'</t[dh]\s*>', ' ', s, flags=re.I)
    s = decode_entities(_strip_tags(s))
    s = '\n'.join(re.sub(r'[ \t\u00a0]+', ' ', line).strip() for line in s.split('\n'))
    return re.sub(r'\n{3,}', '\n\n', s).strip()


def load_html(id: str, html: str) -> dict:
    metadata = {'type': 'html'}
    title = re.search(r'<title\b[^>]*>(.*?)</title\s*>', html, flags=re.S | re.I)
    if title:
        t = re.sub(r'\s+', ' ', decode_entities(_strip_tags(title.group(1)))).strip()
        if t:
            metadata['title'] = t
    return {'id': id, 'text': html_to_text(html), 'metadata': metadata}


# ---------- L3 ----------

def _line_key(line: str) -> str:
    return re.sub(r'[0-9]+', '#', line.strip())


def _edge_line(lines: List[str], from_end: bool) -> int:
    """Index of the first (or last) non-empty line, or -1."""
    order = range(len(lines) - 1, -1, -1) if from_end else range(len(lines))
    return next((i for i in order if lines[i].strip()), -1)


def _drop_repeated(pages: List[List[str]], from_end: bool) -> None:
    """Drop the first or last line if it is the same on every page (digits ignored)."""
    if len(pages) < 3:
        return
    keys = []
    for lines in pages:
        i = _edge_line(lines, from_end)
        keys.append(None if i == -1 else _line_key(lines[i]))
    if keys[0] is None or any(k != keys[0] for k in keys):
        return
    for lines in pages:
        del lines[_edge_line(lines, from_end)]


def load_pdf_pages(id: str, pages: List[dict]) -> dict:
    if not pages:
        raise RuntimeError('no pages')
    seen = set()
    for p in pages:
        if p['pageNumber'] in seen:
            raise RuntimeError(f"duplicate page {p['pageNumber']}")
        seen.add(p['pageNumber'])
    ordered = sorted(pages, key=lambda p: p['pageNumber'])
    lines = [re.sub(r'\r\n?', '\n', p['text']).split('\n') for p in ordered]
    _drop_repeated(lines, from_end=False)  # running headers
    _drop_repeated(lines, from_end=True)  # footers, page numbers like "Page 3 of 10"

    text = ''
    spans = []
    for p, page_lines in zip(ordered, lines):
        # Re-join words hyphenated across a line break: "infor-\nmation" -> "information".
        page_text = normalize_text(re.sub(r'(\w)-\n(\w)', r'\1\2', '\n'.join(page_lines), flags=re.A))
        if not page_text:
            continue
        if text:
            text += '\n\n'
        spans.append({'page': p['pageNumber'], 'start': len(text), 'end': len(text) + len(page_text)})
        text += page_text
    return {'id': id, 'text': text, 'metadata': {'type': 'pdf', 'pageCount': len(ordered)}, 'pageSpans': spans}


def page_at(doc: dict, offset: int) -> int:
    """Page number for a character offset. Separator characters belong to the page before."""
    if offset != int(offset) or not 0 <= offset < len(doc['text']):
        raise ValueError('offset out of range')
    page = doc['pageSpans'][0]['page']
    for span in doc['pageSpans']:
        if span['start'] > offset:
            break
        page = span['page']
    return page
