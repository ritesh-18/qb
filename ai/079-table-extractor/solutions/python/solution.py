# Markdown tables for RAG: parse, serialize per row, and chunk with the header repeated.
# L1: split a row char by char (outer pipes optional, "\|" is a literal pipe); a table is a header
#     line followed by a separator line (":---:" cells), short rows padded, long rows rejected;
#     extract_tables scans a document for header+separator pairs and takes the following pipe lines.
# L2: headers made unique ("Column N" for blanks, "Name (2)" for repeats); each non-empty row becomes
#     "Header: value; ..." with an optional table-name prefix.
# L3: to_markdown escapes pipes; chunk_table greedily grows each chunk while the injected token
#     counter stays within max_tokens, repeating the header in every chunk.


# ---------- L1 ----------

def split_row(line: str) -> List[str]:
    """Split one markdown table line into trimmed cells. `\\|` is a literal pipe."""
    s = line.strip()
    if s.startswith('|'):
        s = s[1:]
    if s.endswith('|') and not s.endswith('\\|'):
        s = s[:-1]
    cells, cur = [], []
    i = 0
    while i < len(s):
        ch = s[i]
        if ch == '\\' and s[i + 1:i + 2] == '|':
            cur.append('|')
            i += 1
        elif ch == '|':
            cells.append(''.join(cur).strip())
            cur = []
        else:
            cur.append(ch)
        i += 1
    cells.append(''.join(cur).strip())
    return cells


def _is_separator_line(line: str) -> bool:
    return '-' in line and all(re.fullmatch(r':?-+:?', c) for c in split_row(line))


def parse_markdown_table(md: str) -> dict:
    lines = [l.strip() for l in re.split(r'\r?\n', md)]
    lines = [l for l in lines if l]
    if len(lines) < 2 or not _is_separator_line(lines[1]):
        raise RuntimeError('missing separator row')
    headers = split_row(lines[0])
    if len(split_row(lines[1])) != len(headers):
        raise RuntimeError('separator row has the wrong number of cells')
    rows = []
    for i, line in enumerate(lines[2:]):
        cells = split_row(line)
        if len(cells) > len(headers):
            raise ValueError(f'row {i} has too many columns')
        rows.append(cells + [''] * (len(headers) - len(cells)))
    return {'headers': headers, 'rows': rows}


def extract_tables(markdown: str) -> List[dict]:
    """Find every table in a markdown document. Non-table text is ignored."""
    lines = re.split(r'\r?\n', markdown)
    tables = []
    i = 0
    while i < len(lines) - 1:
        if '|' in lines[i] and _is_separator_line(lines[i + 1]):
            j = i + 2
            while j < len(lines) and '|' in lines[j] and lines[j].strip():
                j += 1
            tables.append(parse_markdown_table('\n'.join(lines[i:j])))
            i = j
        else:
            i += 1
    return tables


# ---------- L2 ----------

def unique_headers(headers: List[str]) -> List[str]:
    """Empty headers become "Column N"; repeats become "Name (2)", "Name (3)"."""
    seen = Counter()
    out = []
    for i, h in enumerate(headers):
        base = h.strip() or f'Column {i + 1}'
        seen[base] += 1
        out.append(base if seen[base] == 1 else f'{base} ({seen[base]})')
    return out


def serialize_rows(table: dict, opts: dict = None) -> List[str]:
    headers = unique_headers(table['headers'])
    name = (opts or {}).get('tableName')
    prefix = f'{name} | ' if name else ''
    out = []
    for row in table['rows']:
        parts = []
        for i, h in enumerate(headers):
            value = (row[i] if i < len(row) else '').strip()
            if value:
                parts.append(f'{h}: {value}')
        if parts:
            out.append(prefix + '; '.join(parts))
    return out


# ---------- L3 ----------

def to_markdown(headers: List[str], rows: List[List[str]]) -> str:
    def line(cells: List[str]) -> str:
        return '| ' + ' | '.join(c.replace('|', '\\|') for c in cells) + ' |'

    return '\n'.join([line(headers), line(['---'] * len(headers))] + [line(r) for r in rows])


def chunk_table(table: dict, opts: dict) -> List[dict]:
    """Greedy: fill each chunk with as many rows as fit, repeating the header in every chunk."""
    max_tokens, count = opts['maxTokens'], opts['countTokens']
    headers, rows = table['headers'], table['rows']
    if max_tokens != int(max_tokens) or max_tokens < 1:
        raise ValueError('maxTokens must be a positive integer')
    if count(to_markdown(headers, [])) > max_tokens:
        raise ValueError('header alone exceeds maxTokens')
    chunks = []
    start = 0
    while start < len(rows):
        if count(to_markdown(headers, [rows[start]])) > max_tokens:
            raise ValueError(f'row {start} is too large for maxTokens')
        end = start + 1
        while end < len(rows) and count(to_markdown(headers, rows[start:end + 1])) <= max_tokens:
            end += 1
        chunks.append({'text': to_markdown(headers, rows[start:end]), 'rowStart': start, 'rowEnd': end})
        start = end
    return chunks
